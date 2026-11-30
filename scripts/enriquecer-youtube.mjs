#!/usr/bin/env node
// Completa as aulas com dados de cada vídeo no YouTube: data de publicação e professor.
//
// - Professor: lido da descrição do vídeo ("Professor: Nome", "Profa.: Nome", "Docente: Nome",
//   "Aula ministrada por Nome") ou do título ("... - Prof. Nome").
// - Data: data de publicação do vídeo.
// - Nunca sobrescreve o que já está preenchido (inclusive o que foi editado no painel).
// - Aulas que continuam sem professor são consultadas de novo a cada 30 dias, para pegar
//   descrições atualizadas no YouTube.
//
// Fonte: YouTube Data API (se YOUTUBE_API_KEY estiver definida) ou yt-dlp, vídeo a vídeo.
// Uso: node scripts/enriquecer-youtube.mjs [slug ...]
//   MAX_VIDEOS (padrão 150 por execução, só para o yt-dlp), YTDLP (comando, padrão "yt-dlp")

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { professorDaDescricao, professorDoTitulo } from './lib-gemini.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTA_AULAS = path.join(RAIZ, 'src/data/aulas');
const CHAVE_YT = process.env.YOUTUBE_API_KEY;
const MAX_VIDEOS = Number(process.env.MAX_VIDEOS || 150);
const YTDLP = process.env.YTDLP || 'yt-dlp';
const REVER_APOS_DIAS = 30;
const hoje = new Date().toISOString().slice(0, 10);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function precisaConsultar(aula) {
  if (!aula.youtube) return false;
  if (!aula.ytVerificadoEm) return true;
  if (aula.professor && aula.data) return false;
  const dias = (Date.parse(hoje) - Date.parse(aula.ytVerificadoEm)) / 86400000;
  return dias >= REVER_APOS_DIAS;
}

async function dadosPelaApi(ids) {
  const mapa = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const lote = ids.slice(i, i + 50);
    const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${lote.join(',')}&key=${CHAVE_YT}`);
    if (!r.ok) throw new Error(`YouTube API ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const d = await r.json();
    for (const it of d.items ?? []) {
      mapa.set(it.id, { descricao: it.snippet?.description ?? '', data: (it.snippet?.publishedAt ?? '').slice(0, 10) });
    }
  }
  return mapa;
}

function dadosPeloYtDlp(id) {
  const r = spawnSync(YTDLP, ['--skip-download', '--dump-json', '--no-warnings', '--no-playlist', `https://www.youtube.com/watch?v=${id}`], { encoding: 'utf8', timeout: 90000, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    const erro = new Error((r.stderr || r.error?.message || 'falha no yt-dlp').trim().split('\n').pop());
    erro.bloqueio = /sign in|confirm you.re not a bot|429|too many requests/i.test(r.stderr || '');
    throw erro;
  }
  const d = JSON.parse(r.stdout);
  const u = d.upload_date || '';
  return { descricao: d.description ?? '', data: u ? `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}` : '' };
}

async function main() {
  const pedidos = process.argv.slice(2);
  const arquivos = (await readdir(PASTA_AULAS)).filter((f) => f.endsWith('.json')).sort();
  const fila = [];
  for (const f of arquivos) {
    const slug = f.replace(/\.json$/, '');
    if (pedidos.length && !pedidos.includes(slug)) continue;
    const aula = JSON.parse(await readFile(path.join(PASTA_AULAS, f), 'utf8'));
    if (pedidos.length ? aula.youtube : precisaConsultar(aula)) fila.push({ f, slug, aula });
  }
  // Professor no próprio título ("... - Prof. Nome"): não depende do YouTube, vale para todas as aulas
  let doTitulo = 0;
  for (const f of arquivos) {
    const caminho = path.join(PASTA_AULAS, f);
    const aula = JSON.parse(await readFile(caminho, 'utf8'));
    if (aula.professor) continue;
    const nome = professorDoTitulo(aula.tituloOriginal || aula.titulo);
    if (!nome) continue;
    aula.professor = nome;
    await writeFile(caminho, `${JSON.stringify(aula, null, 2)}\n`);
    const naFila = fila.find((x) => x.f === f);
    if (naFila) naFila.aula.professor = nome;
    doTitulo += 1;
    console.log(`  ✓ ${f.replace(/\.json$/, '')}: professor ${nome} (pelo título)`);
  }
  if (doTitulo) console.log(`${doTitulo} professor(es) encontrados nos títulos.`);

  // Primeiro as nunca consultadas
  fila.sort((a, b) => (a.aula.ytVerificadoEm ? 1 : 0) - (b.aula.ytVerificadoEm ? 1 : 0));

  const fonte = CHAVE_YT ? 'YouTube Data API' : 'yt-dlp';
  const lote = CHAVE_YT ? fila : fila.slice(0, MAX_VIDEOS);
  console.log(`${fila.length} aula(s) a consultar no YouTube; nesta execução: ${lote.length} (${fonte}).`);

  let dadosApi = null;
  if (CHAVE_YT) dadosApi = await dadosPelaApi(lote.map((x) => x.aula.youtube));

  const cont = { consultadas: 0, professores: 0, datas: 0, falhas: 0 };
  let bloqueiosSeguidos = 0;
  for (const { f, slug, aula } of lote) {
    let info;
    try {
      info = dadosApi ? dadosApi.get(aula.youtube) : dadosPeloYtDlp(aula.youtube);
      bloqueiosSeguidos = 0;
    } catch (e) {
      cont.falhas += 1;
      console.error(`  ✗ ${slug}: ${e.message}`);
      if (e.bloqueio && ++bloqueiosSeguidos >= 3) {
        console.error('O YouTube está bloqueando as consultas. O restante fica para a próxima execução.');
        console.error('Se isso se repetir, configure o secret YOUTUBE_API_KEY (veja o README).');
        break;
      }
      continue;
    }
    if (!dadosApi) await esperar(1500);
    if (!info) { aula.ytVerificadoEm = hoje; await writeFile(path.join(PASTA_AULAS, f), `${JSON.stringify(aula, null, 2)}\n`); continue; }

    cont.consultadas += 1;
    if (!aula.data && info.data) { aula.data = info.data; cont.datas += 1; }
    if (!aula.professor) {
      const nome = professorDaDescricao(info.descricao) || professorDoTitulo(aula.tituloOriginal || aula.titulo);
      if (nome) { aula.professor = nome; cont.professores += 1; console.log(`  ✓ ${slug}: professor ${nome}`); }
    }
    aula.ytVerificadoEm = hoje;
    await writeFile(path.join(PASTA_AULAS, f), `${JSON.stringify(aula, null, 2)}\n`);
  }
  console.log(`Concluído: ${cont.consultadas} consultada(s), ${cont.professores} professor(es) e ${cont.datas} data(s) preenchidos, ${cont.falhas} falha(s).`);
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
