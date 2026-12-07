# sjb-vila-guarani

Projeto de extração de dados do site atual da Paróquia São João Batista da
Vila Guarani (https://saojoaobatistavilaguarani.com.br/), em preparação para
o site novo. É a primeira fase do projeto: coletar o conteúdo existente em um
formato estruturado que possa ser reimportado depois no admin novo.

## Contexto

- Site atual: WordPress, sem API pública estável para o conteúdo relevante.
- Site novo: hospedado no Firebase, com autenticação no Firebase Auth e dados
  no Firestore. Por isso a extração já usa um formato organizado por
  "coleção" → lista de "documentos" com `id`, pensado para mapear
  razoavelmente bem para collections/documents do Firestore numa fase futura
  de import (fase 2, fora do escopo deste projeto).

## O que é extraído

- Banners da área superior da home (Revolution Slider).
- Imagens de todos os carrosséis da home.
- Textos gerais da home (headings e parágrafos).
- Texto e escala do bloco "Horário das Missas" da home.
- Textos e imagens da página/seção "Missa Presencial".
- Título, descrição e imagens de cada pastoral listada em `/pastorais/`.
- Todos os posts da seção "Acontece na Paróquia" (`/blog-streampage/`):
  título, data, autor, categoria, corpo (HTML/texto), imagem destacada e
  todas as imagens do corpo de cada post (`scripts/scrape_posts.py`).

## Uso

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 scripts/scrape.py                 # home, Missa Presencial, pastorais -> data/extracted.json
python3 scripts/download_extracted_media.py  # baixa/mirror as mídias de data/extracted.json
python3 scripts/scrape_posts.py            # posts de "Acontece na Paróquia" -> data/blog_posts.json
```

O `scrape_posts.py` é resiliente a bloqueios intermitentes do WAF do site:
faz checkpoint incremental em `data/.scrape_posts_checkpoint.json` e
`data/.scrape_posts_urls.json`, pode ser interrompido e retomado sem
reprocessar nem rebaixar nada, e usa throttling generoso (2.5–4.5s entre
requisições, com backoff em caso de 403/404/429/503). Aceita `--max-pages`,
`--limit` e `--save-every` para execuções parciais/teste.

**Nota histórica:** a API REST do WordPress (`/wp-json/wp/v2/posts`) foi
tentada primeiro e ficou bloqueada (HTTP 404) de forma persistente por um
WAF/plugin de segurança que detectou uso automatizado — o script baseado
nela foi preservado só como referência em
`scripts/deprecated/scrape_blog_wpjson_DEPRECATED.py` (ver
`scripts/deprecated/README.md`). A extração de posts hoje usa scraping HTML
normal, com User-Agent de navegador e throttling.

## Formato de saída

```json
{
  "home": {
    "id": "home",
    "banners": [{"id": "banner-1", "imageUrl": "...", "order": 1}],
    "carousels": [{"id": "carousel-1", "images": ["..."]}],
    "headings": ["..."],
    "paragraphs": ["..."],
    "horarioMissas": {"title": "HORÁRIO DAS MISSAS", "schedule": ["..."]},
    "sourceUrl": "https://saojoaobatistavilaguarani.com.br/"
  },
  "missaPresencial": {
    "id": "missa-presencial",
    "title": "Missa Presencial",
    "body": "...",
    "images": ["..."],
    "sourceUrl": "..."
  },
  "pastorais": [
    {
      "id": "acao-social",
      "title": "AÇÃO SOCIAL",
      "description": "...",
      "images": ["..."],
      "sourceUrl": "..."
    }
  ],
  "meta": {"sourceSite": "...", "extractedPastoraisCount": 24}
}
```

## Mídias

Todas as imagens referenciadas (banners, carrosséis, pastorais, Missa
Presencial e posts de "Acontece na Paróquia") são espelhadas localmente em
`data/media/<categoria>/`, com dedup por URL e por conteúdo (hash sha256) via
`scripts/media_utils.py` — a mesma imagem referenciada por URLs diferentes
gera só uma cópia física. Cada item no JSON ganha um campo `localPath`
(ou `localPaths`) apontando para o arquivo local, mantendo também a URL
remota original como referência histórica.

## Fase 2: site novo (home page) — `apps/api` + `apps/web`

Monorepo npm workspaces com um back-end próprio (API REST) e um front-end
Next.js que consomem **somente** os dados já extraídos localmente
(`data/extracted.json`, `data/media/`). Nenhuma chamada, imagem ou link do
front-end referencia o domínio/servidor do site WordPress atual — toda mídia
é reescrita para URLs da própria API a partir dos campos `localPath` /
`localPaths`.

### Estrutura

- `apps/api` — Node.js + Express + TypeScript. Lê `data/extracted.json`,
  expõe endpoints REST e serve as mídias de `data/media/` em `/media/*`.
- `apps/web` — Next.js 14 (App Router) + TypeScript. Componentes com CSS
  Modules (`Component.module.css`), hooks separados da JSX, skeleton de
  carregamento (sem tela em branco) via `Suspense`.

### Endpoints da API (`apps/api`, porta 4000 por padrão)

- `GET /health`
- `GET /api/menu` — logo, barra superior, itens de navegação, redes sociais.
- `GET /api/home` — banners, carrosséis, textos e horário das missas da home.
- `GET /api/missa-presencial` — texto e imagens da seção Missa Presencial.
- `GET /api/pastorais` e `GET /api/pastorais/:id`.
- `GET /media/*` — arquivos estáticos de `data/media/`.

### Rodando em desenvolvimento local

```bash
# na raiz do repo
npm install

# opção 1: subir API e front-end juntos (usa concurrently)
npm run dev

# opção 2: cada um em um terminal separado
npm run dev:api   # http://localhost:4000
npm run dev:web   # http://localhost:3000
```

Variáveis de ambiente (opcionais, ver `.env.example` em cada app):

- `apps/api/.env`: `API_PORT` (padrão 4000), `API_PUBLIC_URL`, `WEB_ORIGIN`
  (padrão `http://localhost:3000`, usado no CORS).
- `apps/web/.env`: `NEXT_PUBLIC_API_URL` (padrão `http://localhost:4000`).

### Build de produção

```bash
npm run build   # builda apps/api (tsc) e apps/web (next build)
npm run start   # sobe os dois builds
```

### Escopo desta fase

Somente a home page (navegação/menu completo + conteúdo da home). Blog,
posts individuais e páginas de detalhe das pastorais ficam para uma fase
futura.

## Limitações conhecidas

- A lista de pastorais (`scripts/scrape.py::PASTORAL_LINKS`) é mantida
  explícita a partir do menu `/pastorais/` no momento da extração. Se novas
  pastorais forem adicionadas no site atual antes da migração final, revisar
  essa lista.
- `scripts/scrape_posts.py` é sensível a bloqueio por WAF se executado sem o
  throttling padrão; reduzir `SLEEP_MIN`/`SLEEP_MAX` não é recomendado.
