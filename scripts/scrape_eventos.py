#!/usr/bin/env python3
"""
Scraper dedicado e rápido só para as páginas /evento/* (tipo de post
"Eventos" via plugin The Events Calendar), que NÃO aparecem na REST API
pública (wp-json/wp/v2/tribe_events retorna 0 -- provavelmente só expõe
eventos futuros).

Reaproveita a lógica de extração de scripts/scrape_posts.py (extract_post,
download_media) mas com throttle bem mais leve, já que são só ~88 páginas
(vs. 605+ do scraper completo que levaria ~24h).

Uso:
    python3 scripts/scrape_eventos.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import scrape_posts as sp  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent
URLLIST_PATH = REPO_ROOT / "data" / ".scrape_posts_urls.json"
OUTPUT_PATH = REPO_ROOT / "data" / "blog_posts_eventos.json"
CHECKPOINT_PATH = REPO_ROOT / "data" / ".scrape_eventos_checkpoint.json"

# throttle mais leve (ainda com jitter, só não os 2.5-4.5s do scraper cheio)
sp.SLEEP_MIN, sp.SLEEP_MAX = 1.2, 2.2


def main() -> int:
    all_urls = json.loads(URLLIST_PATH.read_text(encoding="utf-8"))
    # forçar domínio www: o apex (sem www) tem retornado 404 de forma
    # intermitente (WAF/cache flaky) para rotas /evento/*, enquanto www
    # tem respondido 200 de forma consistente nos testes manuais.
    evento_urls = [
        u.replace("https://saojoaobatistavilaguarani.com.br/", "https://www.saojoaobatistavilaguarani.com.br/")
        for u in all_urls if "/evento/" in u
    ]
    print(f"Total de URLs /evento/*: {len(evento_urls)}")

    output = sp.load_json(OUTPUT_PATH, {"eventos": []})
    posts = output.setdefault("eventos", [])
    done_slugs: set[str] = set(sp.load_json(CHECKPOINT_PATH, []))

    processed = 0
    for url in evento_urls:
        slug = url.rstrip("/").rsplit("/", 1)[-1]
        if slug in done_slugs:
            continue
        print(f"[evento] {slug}")
        try:
            doc = sp.extract_post(url)
        except Exception as exc:  # noqa: BLE001
            print(f"  ERRO ao processar {url}: {exc}")
            doc = None
        if doc is not None:
            posts.append(doc)
            done_slugs.add(slug)
            processed += 1
            if processed % 5 == 0:
                sp.save_json(OUTPUT_PATH, output)
                sp.save_json(CHECKPOINT_PATH, sorted(done_slugs))
                print(f"  [checkpoint] {processed} eventos salvos nesta execução "
                      f"({len(posts)} no total)")
        sp.throttle()

    sp.save_json(OUTPUT_PATH, output)
    sp.save_json(CHECKPOINT_PATH, sorted(done_slugs))
    print(f"[evento] FIM. {len(posts)} eventos salvos em {OUTPUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
