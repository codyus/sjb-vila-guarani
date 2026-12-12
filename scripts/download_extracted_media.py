#!/usr/bin/env python3
"""
Baixa (espelha) localmente TODAS as mídias já referenciadas em
data/extracted.json (banners da home, carrosséis, imagens de Missa
Presencial e de cada pastoral), gravando os arquivos em
data/media/<categoria>/ e adicionando um campo `localPath` em cada item,
mantendo a URL remota original (`imageUrl`/`images`) como referência
histórica.

Uso:
    python3 scripts/download_extracted_media.py
"""
from __future__ import annotations

import json
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from media_utils import download_media  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent
EXTRACTED_PATH = REPO_ROOT / "data" / "extracted.json"

SLEEP_MIN, SLEEP_MAX = 1.5, 3.0


def throttle() -> None:
    time.sleep(random.uniform(SLEEP_MIN, SLEEP_MAX))


def download_one(url: str, category: str) -> dict | None:
    if not url:
        return None
    result = download_media(url, category)
    throttle()
    return result


def process_image_list(urls: list[str], category: str) -> list[dict]:
    out = []
    for url in urls:
        entry = download_one(url, category)
        out.append({
            "url": url,
            "localPath": entry["localPath"] if entry else None,
        })
    return out


def main() -> int:
    data = json.loads(EXTRACTED_PATH.read_text(encoding="utf-8"))

    # Banners da home
    home = data.get("home", {})
    for banner in home.get("banners", []):
        url = banner.get("imageUrl")
        print(f"banner {banner.get('id')}: {url}")
        entry = download_one(url, "home")
        banner["localPath"] = entry["localPath"] if entry else None

    # Carrosséis da home
    for carousel in home.get("carousels", []):
        print(f"carousel {carousel.get('id')}: {len(carousel.get('images', []))} imagens")
        images = carousel.get("images", [])
        local_paths = []
        for url in images:
            entry = download_one(url, "home")
            local_paths.append(entry["localPath"] if entry else None)
        carousel["localPaths"] = local_paths

    # Missa Presencial
    missa = data.get("missaPresencial", {})
    if missa:
        print(f"missaPresencial: {len(missa.get('images', []))} imagens")
        local_paths = []
        for url in missa.get("images", []):
            entry = download_one(url, "missa-presencial")
            local_paths.append(entry["localPath"] if entry else None)
        missa["localPaths"] = local_paths

    # Pastorais
    for pastoral in data.get("pastorais", []):
        imgs = pastoral.get("images", [])
        if not imgs:
            continue
        print(f"pastoral {pastoral.get('id')}: {len(imgs)} imagens")
        local_paths = []
        for url in imgs:
            entry = download_one(url, "pastorais")
            local_paths.append(entry["localPath"] if entry else None)
        pastoral["localPaths"] = local_paths

    EXTRACTED_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Gravado em {EXTRACTED_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
