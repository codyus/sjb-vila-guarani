#!/usr/bin/env python3
"""
Busca TODOS os posts de "Acontece na Paróquia" via REST API pública do
WordPress (wp-json/wp/v2/posts), muito mais rápido que o scraping HTML
(scripts/scrape_posts.py).

Não baixa imagens nem toca em data/blog_posts.json / data/media/_index.json
(arquivos usados pelo scraper que pode estar rodando em paralelo) --
escreve tudo em arquivos separados para não gerar condição de corrida:
  - data/blog_posts_api.json       (posts completos)
  - data/.fetch_posts_api_log.json (metadados da execução)

Uso:
    python3 scripts/fetch_posts_via_api.py
"""
from __future__ import annotations

import json
import random
import re
import time
from pathlib import Path

import requests

BASE_URL = "https://www.saojoaobatistavilaguarani.com.br"
API_URL = f"{BASE_URL}/wp-json/wp/v2/posts"

REPO_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_PATH = REPO_ROOT / "data" / "blog_posts_api.json"
LOG_PATH = REPO_ROOT / "data" / ".fetch_posts_api_log.json"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
}

PER_PAGE = 100
SLEEP_MIN, SLEEP_MAX = 4.0, 7.0  # mesmo espírito do throttle do scraper HTML
MAX_RETRIES = 6
RETRY_SLEEP_BASE = 20

IMG_RE = re.compile(r'<img[^>]+src=["\']([^"\'>]+)["\']')
SIZE_SUFFIX_RE = re.compile(r"-\d+x\d+(?=\.\w+$)")


def strip_tags(html: str) -> str:
    return re.sub(r"<[^>]+>", " ", html or "").strip()


def to_full_size(url: str) -> str:
    return SIZE_SUFFIX_RE.sub("", url)


def fetch_page(page: int) -> tuple[list[dict], int]:
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            resp = requests.get(
                API_URL,
                params={"per_page": PER_PAGE, "page": page, "_embed": 1},
                headers=HEADERS,
                timeout=30,
            )
        except requests.RequestException as exc:
            wait = RETRY_SLEEP_BASE * attempt
            print(f"  erro de rede na página {page}: {exc} (tentativa {attempt}/{MAX_RETRIES}); aguardando {wait}s")
            time.sleep(wait)
            continue
        if resp.status_code == 200:
            total = int(resp.headers.get("X-WP-Total", "0"))
            return resp.json(), total
        wait = RETRY_SLEEP_BASE * attempt
        print(f"  HTTP {resp.status_code} na página {page} (tentativa {attempt}/{MAX_RETRIES}); aguardando {wait}s")
        time.sleep(wait)
    raise RuntimeError(f"falha definitiva ao buscar página {page} após {MAX_RETRIES} tentativas")


def transform(post: dict) -> dict:
    content_html = post.get("content", {}).get("rendered", "")
    title = post.get("title", {}).get("rendered", "")
    slug = post.get("slug", "")
    link = post.get("link", "")
    date_iso = post.get("date", "")

    embedded = post.get("_embedded", {})
    author_name = None
    authors = embedded.get("author") or []
    if authors:
        author_name = authors[0].get("name")

    categories = []
    for group in embedded.get("wp:term", []):
        for term in group:
            if term.get("taxonomy") == "category":
                name = term.get("name")
                if name and name not in categories:
                    categories.append(name)

    image_urls = []
    for src in IMG_RE.findall(content_html):
        if src not in image_urls:
            image_urls.append(src)

    featured_url = None
    media = embedded.get("wp:featuredmedia") or []
    if media and media[0].get("source_url"):
        featured_url = media[0]["source_url"]
    elif image_urls:
        featured_url = to_full_size(image_urls[0])

    return {
        "id": str(post.get("id")),
        "slug": slug,
        "sourceUrl": link,
        "title": strip_tags(title),
        "dateISO": date_iso,
        "author": author_name,
        "categories": categories,
        "contentHtml": content_html,
        "contentText": strip_tags(content_html),
        "images": [{"url": u, "fullUrl": to_full_size(u)} for u in image_urls],
        "featuredImage": {"url": featured_url} if featured_url else None,
    }


def main() -> None:
    all_posts: list[dict] = []
    page = 1
    total_expected = None
    while True:
        print(f"[api] buscando página {page} (per_page={PER_PAGE})...")
        raw_posts, total = fetch_page(page)
        if total_expected is None:
            total_expected = total
            print(f"[api] total de posts reportado pela API: {total_expected}")
        if not raw_posts:
            print("[api] página vazia, fim da paginação.")
            break
        for p in raw_posts:
            all_posts.append(transform(p))
        print(f"[api]   +{len(raw_posts)} posts (acumulado: {len(all_posts)}/{total_expected})")
        if len(all_posts) >= total_expected:
            break
        page += 1
        time.sleep(random.uniform(SLEEP_MIN, SLEEP_MAX))

    OUTPUT_PATH.write_text(
        json.dumps({"acontecenaParoquia": all_posts}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    LOG_PATH.write_text(
        json.dumps(
            {
                "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
                "total_posts": len(all_posts),
                "total_expected": total_expected,
                "source": API_URL,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"[api] FIM. {len(all_posts)} posts salvos em {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
