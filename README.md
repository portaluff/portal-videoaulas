# Portal de Videoaulas UFF

Novo site do **Portal de Videoaulas da Universidade Federal Fluminense**, projeto de extensão do Instituto Biomédico (coordenação: Prof. Ismar Araujo de Moraes).

O site é **estático**: as páginas são geradas a partir de arquivos de dados e publicadas gratuitamente no **GitHub Pages**. Os vídeos continuam hospedados no **YouTube**.

- Endereço provisório: https://portaluff.github.io/portal-videoaulas/
- Tecnologia: [Astro](https://astro.build) (gerador de site estático), sem banco de dados e sem servidor próprio.

## O que o site tem

- Página inicial com abertura animada (a sigla UFF vira o botão de play), busca, áreas, aulas mais assistidas e trilhas.
- Páginas por **disciplina**, com filtros por tema, por recursos (quiz, resumo) e ordenação.
- Página de cada **videoaula**: player do YouTube, resumo e **quiz com feedback imediato** (gerados por IA e revisados pelo professor), referências e espaço para dúvidas (a ativar).
- **Trilhas de estudo**: sequências de aulas com navegação entre elas.
- **Busca** em todas as aulas.
- **Área do professor** em `/admin/` para editar o conteúdo sem mexer em código.

## Onde fica o conteúdo

| O quê | Arquivo |
|---|---|
| Cada videoaula | `src/data/aulas/<endereco-da-aula>.json` |
| Áreas e disciplinas | `src/data/areas.json` |
| Trilhas de estudo | `src/data/trilhas.json` |

O nome do arquivo da aula vira o endereço da página: `src/data/aulas/rins.json` → `/aula/rins/`.

Exemplo de aula (veja `src/data/aulas/rins.json`, que tem resumo e quiz completos):

```json
{
  "titulo": "Rins",
  "disciplina": "anatomia",
  "tema": "Sistema urinário",
  "youtube": "ID_DO_VIDEO",
  "professor": "Nome do professor",
  "data": "2013-06-07",
  "views": 53081,
  "descricao": "Texto curto sobre a aula.",
  "resumo": [{ "rotulo": "Localização", "texto": "..." }],
  "resumoRevisado": false,
  "quiz": [{ "pergunta": "...", "opcoes": ["A", "B", "C", "D"], "correta": 1, "explicacao": "..." }],
  "quizRevisado": false,
  "referencias": ["..."]
}
```

- `youtube`: só o código do vídeo (o que vem depois de `v=` no link).
- `correta`: número da alternativa certa, começando em **1**.
- `resumoRevisado` / `quizRevisado`: mude para `true` só depois que o professor conferir o que a IA gerou.

> **Conteúdo de amostra:** as aulas atuais vieram das páginas públicas do portal antigo (títulos, datas e visualizações), ainda sem o código do YouTube e sem professor. Elas serão substituídas pela migração completa do banco de dados do Drupal.

## Publicação

Cada `push` na branch `main` gera e publica o site automaticamente (`.github/workflows/deploy.yml`).

Configuração única no GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### Usar o domínio próprio

1. No provedor do domínio (ou na STI, se for um subdomínio de uff.br), crie um registro **CNAME** apontando para `portaluff.github.io`.
2. No GitHub: **Settings → Pages → Custom domain**, informe o domínio e marque **Enforce HTTPS**.
3. Em `.github/workflows/deploy.yml`, troque `SITE_URL` pelo domínio (`https://...`) e `BASE_PATH` por `/`.
4. Peça à STI para redirecionar `videoaulas.uff.br` para o novo domínio, para os links antigos continuarem funcionando.

## Painel do professor (`/admin/`)

O painel usa o [Sveltia CMS](https://sveltiacms.app) (compatível com o Decap CMS): formulários para criar e editar aulas, revisar resumos e quizzes, classificar vídeos e organizar trilhas. Cada alteração vira um commit e o site se republica sozinho.

### Entrar com token (funciona agora)

1. Logado no GitHub como **portaluff**, abra **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. *Resource owner*: `portaluff`. *Repository access*: **Only select repositories** → `portal-videoaulas`.
3. *Permissions → Repository permissions*: **Contents: Read and write** e **Pull requests: Read and write** (Metadata: Read-only entra sozinho).
4. Escolha a validade, gere e copie o token.
5. Abra `/admin/`, escolha entrar com **token de acesso pessoal** e cole o token. Ele fica salvo só naquele navegador.

Trate o token como uma senha: não envie por chat ou e-mail. Se vazar, apague-o na mesma tela do GitHub e gere outro.

### Botão "Entrar com GitHub" (para professores)

Para quem não é técnico, o ideal é o botão de login. Ele exige um pequeno serviço de autenticação gratuito ([sveltia-cms-auth](https://github.com/sveltia/sveltia-cms-auth), no Cloudflare Workers) e um *OAuth App* no GitHub; depois, basta preencher `base_url` em `public/admin/config.yml`. Cada professor precisa de uma conta no GitHub adicionada como colaboradora do repositório.

## Vídeos do canal do YouTube

O workflow `.github/workflows/importar-canal.yml` lista todos os vídeos públicos do canal [@videoaulasuff](https://youtube.com/@videoaulasuff) e cadastra como aula cada vídeo que ainda não está no site. Roda todo dia às 02:47 e manualmente em **Actions → Importar vídeos do canal do YouTube → Run workflow**. Assim, **basta publicar um vídeo no canal** para ele aparecer no site no dia seguinte, já com resumo e quiz gerados para revisão.

- A disciplina vem da etiqueta no título do vídeo: `[ANATOMIA] Rins` → Anatomia; `[Termodinâmica] Cap. ...` → Física (tema Termodinâmica); `[Medicina Veterinária] Fisiologia: ...` → Fisiologia veterinária. Para a classificação automática funcionar, mantenha esse padrão nos títulos novos.
- Vídeos sem etiqueta reconhecível vão para **Outros → Outros vídeos**; classifique-os pelo painel (campo Disciplina).
- Se já existir uma aula com o mesmo título e sem vídeo, o vídeo é vinculado a ela em vez de criar outra.
- Aulas que já têm vídeo nunca são alteradas pela importação.
- A lista é obtida com o `yt-dlp`. Se o YouTube bloquear a listagem, crie uma chave da **YouTube Data API v3** no Google Cloud e salve como secret `YOUTUBE_API_KEY`: a importação passa a usar a API oficial.

## Professor e data das aulas

- **Pela descrição do vídeo (recomendado):** ao publicar no YouTube, coloque na descrição uma linha **`Professor: Nome Sobrenome`** (também valem `Professora:`, `Prof.:`, `Docente:` e `Aula ministrada por`). A importação diária lê a descrição e a data de publicação de cada vídeo e preenche os campos.
- **Pelo título:** títulos como `Tronco encefálico - Prof. Roberto Fabri` também são reconhecidos.
- **Pela IA:** se o professor disser o nome no vídeo ou ele aparecer escrito na tela, a IA preenche ao gerar o resumo e marca *Professor sugerido pela IA* para conferência no painel. Ela não deduz nomes.
- Nada disso sobrescreve o que já foi preenchido. Aulas que continuam sem professor são consultadas de novo no YouTube a cada 30 dias — então dá para corrigir as descrições antigas no próprio YouTube.
- O acervo existente é consultado aos poucos (150 vídeos por dia com o `yt-dlp`). Com o secret `YOUTUBE_API_KEY`, tudo é consultado de uma vez.

## Títulos sempre em português

Todo título de aula fica em português do Brasil.

- **Na importação:** vídeo novo com título em outro idioma ganha um título traduzido pelo Gemini (só texto, não gasta a cota de vídeo).
- **Ao gerar resumo e quiz:** a IA assiste ao vídeo e reformula o título de acordo com o conteúdo, mantendo numeração de capítulo/aula e nome do professor.
- O título original do YouTube fica guardado em `tituloOriginal`, aparece na página da aula e também é encontrado pela busca.
- A IA só troca títulos que ela mesma criou (`tituloAutomatico`). Se alguém editar o título pelo painel, ele não é mais alterado.

## Resumo e quiz com IA (Gemini)

O workflow `.github/workflows/gerar-conteudo-ia.yml` gera automaticamente o **resumo** e o **quiz** de cada aula que tenha vídeo no YouTube e ainda esteja sem esse conteúdo. Ele envia o link do vídeo para a API do Gemini (Google), que analisa a aula diretamente — não é preciso transcrição.

- **Quando roda:** sempre que uma aula é cadastrada ou alterada, todo dia às 03:17 (para ir processando o acervo aos poucos) e manualmente em **Actions → Gerar resumo e quiz com IA → Run workflow**.
- **Custo:** usa a faixa gratuita do Gemini, que aceita até 8 horas de vídeo do YouTube por dia. Cada execução soma a duração dos vídeos e para em 7,5 h (`MAX_HORAS`) ou 30 aulas (`MAX_AULAS`), começando pelas aulas mais assistidas. Se o limite diário estourar antes, o restante fica para o dia seguinte. Só funciona com vídeos **públicos**.
- **Revisão:** tudo o que a IA gera entra como *aguardando revisão* (`resumoRevisado` e `quizRevisado` = `false`). O professor confere no painel e marca como revisado.
- **Exibição:** em `src/data/config.json` (ou no painel, em *Organização → Configurações*), `mostrarConteudoNaoRevisado`:
  - `true` — mostra o conteúdo ainda não revisado com o aviso "Aguardando revisão" (útil na fase de testes);
  - `false` — o conteúdo só aparece depois de revisado (recomendado quando o portal estiver em uso).
- **Nunca sobrescreve:** aulas que já têm resumo ou quiz não são alteradas. Para gerar de novo, apague o resumo/quiz da aula. Para não gerar numa aula específica, marque *Não gerar resumo/quiz com IA*.

### Configurar a chave (uma vez)

1. Crie uma chave gratuita no [Google AI Studio](https://aistudio.google.com) com a conta Google do projeto (*Get API key → Create API key*).
2. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**, nome `GEMINI_API_KEY`, valor = a chave.
3. (Opcional) Em **Variables**, crie `GEMINI_MODEL` para trocar o modelo usado (o Google renomeia modelos com frequência; o padrão está em `scripts/gerar-conteudo-ia.mjs`).

Nunca coloque a chave no código nem a envie por chat ou e-mail.

### Trocar de fornecedor de IA

Toda a chamada à IA fica na função `chamarGemini` de `scripts/gerar-conteudo-ia.mjs`. Se a faixa gratuita do Gemini mudar, basta trocar essa função por outro fornecedor que devolva o mesmo formato (descrição, resumo e quiz).

## Rodar no computador

Requer Node.js 22.23.4 ou mais recente (Node 24 recomendado).

```bash
npm install
npm run dev      # abre em http://localhost:4321/portal-videoaulas/
npm run build    # gera o site em dist/
```

## Próximas etapas

- [x] Importar os vídeos do canal do YouTube.
- [ ] Completar disciplina, professor e visualizações com o backup `.sql` do Drupal.
- [ ] Classificar os vídeos que ficaram em *Outros vídeos*.
- [ ] Configurar o login do painel do professor (OAuth).
- [ ] Apontar o domínio próprio.
- [ ] Configurar a chave do Gemini (`GEMINI_API_KEY`).
- [ ] Ativar o espaço de dúvidas (comunidade) e o progresso do aluno com login.
