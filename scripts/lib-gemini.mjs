// Funções comuns para chamar a API do Gemini (usadas pela importação e pela geração de resumo/quiz).
import http from 'node:http';
import https from 'node:https';

export const ENDPOINT = process.env.GEMINI_ENDPOINT || 'https://generativelanguage.googleapis.com/v1beta';
export const MODELO = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
export const CHAVE = process.env.GEMINI_API_KEY;
const TEMPO_MAXIMO_MS = Number(process.env.TEMPO_MAXIMO_MS || 20 * 60 * 1000);

// O Gemini pode levar vários minutos para analisar uma aula longa. O fetch do Node desiste após
// 5 minutos sem resposta, então usamos http(s) direto, com tempo máximo configurável (padrão 20 min).
export function postarJSON(url, corpo, cabecalhos) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const dados = JSON.stringify(corpo);
    const req = (u.protocol === 'http:' ? http : https).request(u, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(dados), ...cabecalhos },
    }, (res) => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { texto += c; });
      res.on('end', () => resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, texto }));
    });
    req.setTimeout(TEMPO_MAXIMO_MS, () => req.destroy(new Error(`sem resposta do Gemini em ${Math.round(TEMPO_MAXIMO_MS / 60000)} minutos`)));
    req.on('error', reject);
    req.end(dados);
  });
}

/** Pedido só de texto (sem vídeo) que devolve JSON no formato do esquema. */
export async function gerarJSONTexto(pedido, esquema) {
  const resp = await postarJSON(`${ENDPOINT}/models/${encodeURIComponent(MODELO)}:generateContent`, {
    contents: [{ role: 'user', parts: [{ text: pedido }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: esquema, temperature: 0.2 },
  }, { 'x-goog-api-key': CHAVE });
  if (!resp.ok) { const e = new Error(`Gemini respondeu ${resp.status}: ${resp.texto.slice(0, 300)}`); e.status = resp.status; throw e; }
  const parte = JSON.parse(resp.texto)?.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === 'string');
  if (!parte) throw new Error('Resposta do Gemini sem texto');
  return JSON.parse(parte.text);
}

// Heurística para títulos que não estão em português (o Gemini confirma ao assistir ao vídeo).
const INGLES = /\b(the|of|and|in|to|for|with|system|physiology|anatomy|homeostasis|reproduction|chapter|ch|part|introduction|large|small|male|female|heart|lung|blood|function|regulation|control|balance|equine|bovine|canine|feline|kidney|vision|hearing|errors|law|field|equations|energy|lecture|class|structure|muscle|bones?|joint|digestive|respiratory|nervous|endocrine|hormones?|exercise|temperature|feedback|organ|murmur|splitting|sound|maneuver|technique|methods|aspects|stages|cycle|sleep|thyroid|lactation|disposal|management|how)\b/i;
const PORTUGUES = /[ãõçáéíóúâêôà]|\b(de|da|do|das|dos|em|no|na|nos|nas|para|com|sistema|fisiologia|aula|anatomia|técnica|tecnica)\b/i;
export function tituloPareceEstrangeiro(titulo) {
  const parte = String(titulo).split(' — ').pop();
  return INGLES.test(parte) && !PORTUGUES.test(parte);
}

export const REGRAS_TITULO = `Regras para o título em português do Brasil:
- Descreva com clareza o assunto da aula, usando a terminologia técnica correta da área em português.
- Mantenha numeração de capítulo, aula ou parte (ex.: "Cap. 6.01", "Aula 03", "Parte 1", "2.") e o nome do professor, se houver.
- Se o título atual começar com um tema seguido de travessão (ex.: "Termodinâmica — "), mantenha esse começo.
- Não use colchetes, etiquetas nem aspas; não invente informação que não esteja no título ou no vídeo.
- Seja curto (no máximo 90 caracteres).`;

// ---------- Professor ----------
// Tira títulos e honoríficos do começo do nome ("Prof. Dr. Fulano" → "Fulano").
export function limparNomeProfessor(nome) {
  let n = String(nome ?? '').replace(/\s+/g, ' ').trim();
  n = n.replace(/^[\s:–—-]+|[\s.,;:–—-]+$/g, '');
  for (let i = 0; i < 4; i++) {
    n = n.replace(/^(prof(?:essor|essora|a|ª)?\.?|dr(?:a|ª)?\.?|me\.?|ma\.?|msc\.?|phd\.?)\s+/i, '');
  }
  if (n.length < 3 || n.length > 80) return '';
  if (!/[A-Za-zÀ-ú]{2}/.test(n)) return '';
  return n;
}

// "Professor: Fulano", "Profa.: Fulana", "Docente: ...", "Aula ministrada por ..." na descrição do vídeo.
const ROTULO_PROFESSOR = /^\s*(?:professor(?:a|\(a\))?|prof(?:a|ª)?\.?|docente|ministrad[ao]\s+por|aula\s+ministrada\s+por|apresentad[ao]\s+por)\s*[:\-–—]?\s+(.+)$/i;
export function professorDaDescricao(descricao) {
  for (const linha of String(descricao ?? '').split(/\r?\n/)) {
    const m = linha.match(ROTULO_PROFESSOR);
    if (m) {
      const nome = limparNomeProfessor(m[1].split(/\s[|•]\s|\s{2,}|https?:\/\//)[0]);
      if (nome) return nome;
    }
  }
  return '';
}

// "Tronco encefálico - Prof. Roberto Fabri" → "Roberto Fabri"
export function professorDoTitulo(titulo) {
  const m = String(titulo ?? '').match(/\b(?:[Pp]rof(?:essor|essora|a|ª)?\.?)\s+((?:[Dd]r(?:a|ª)?\.?\s+)?[A-ZÀ-Ý][\wÀ-ÿ'’-]+(?:\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ý][\wÀ-ÿ'’-]+)*)/);
  return m ? limparNomeProfessor(m[1]) : '';
}
