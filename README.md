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

## Uso

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python3 scripts/scrape.py
```

Gera `data/extracted.json`.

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

## Limitações conhecidas

- A lista de pastorais (`scripts/scrape.py::PASTORAL_LINKS`) é mantida
  explícita a partir do menu `/pastorais/` no momento da extração. Se novas
  pastorais forem adicionadas no site atual antes da migração final, revisar
  essa lista.
- Imagens não são baixadas localmente; apenas as URLs do site atual são
  capturadas. Download/upload para storage novo é parte de uma fase
  posterior.
