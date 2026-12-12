"""
Utilidades compartilhadas para baixar (espelhar) mídias remotas do site atual
para dentro do repositório, em data/media/<categoria>/.

Características:
- Dedup por URL: se a mesma URL já foi baixada antes (registrada no índice),
  não baixa de novo.
- Dedup por conteúdo (hash sha256): se duas URLs diferentes apontam para o
  mesmo arquivo binário, mantém só uma cópia local e as duas entradas no
  índice apontam para o mesmo `localPath`.
- Nome de arquivo local tenta preservar o nome original (último segmento da
  URL); em caso de colisão de nome com conteúdo diferente, usa um sufixo
  curto do hash para desambiguar.
- Índice persistido em data/media/_index.json (url -> {localPath, sha256,
  bytes}) para permitir retomar sem re-baixar nada.
- Throttling: um sleep (com jitter) é aplicado pelo CALLER entre chamadas a
  download_media (não aqui), para controlar a cadência de requisições de
  página E de imagem de forma unificada.
"""
from __future__ import annotations

import hashlib
import json
import mimetypes
import os
import re
from pathlib import Path
from urllib.parse import urlparse, unquote

import requests

REPO_ROOT = Path(__file__).resolve().parent.parent
MEDIA_ROOT = REPO_ROOT / "data" / "media"
INDEX_PATH = MEDIA_ROOT / "_index.json"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    "Referer": "https://saojoaobatistavilaguarani.com.br/",
}


def _load_index() -> dict:
    if INDEX_PATH.exists():
        try:
            return json.loads(INDEX_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return {}
    return {}


def _save_index(index: dict) -> None:
    MEDIA_ROOT.mkdir(parents=True, exist_ok=True)
    tmp = INDEX_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(INDEX_PATH)


_INDEX_CACHE: dict | None = None


def _index() -> dict:
    global _INDEX_CACHE
    if _INDEX_CACHE is None:
        _INDEX_CACHE = _load_index()
    return _INDEX_CACHE


def _sanitize_filename(name: str) -> str:
    name = unquote(name)
    name = re.sub(r"[^A-Za-z0-9._-]+", "-", name).strip("-")
    return name or "arquivo"


def _hash_by_content(index: dict) -> dict:
    """Reverse map sha256 -> localPath, built from the index values."""
    by_hash = {}
    for entry in index.values():
        if isinstance(entry, dict) and entry.get("sha256"):
            by_hash[entry["sha256"]] = entry["localPath"]
    return by_hash


def download_media(url: str, category: str, timeout: int = 30) -> dict | None:
    """
    Baixa `url` para data/media/<category>/<nome>, com dedup por URL e por
    conteúdo. Retorna {"url":..., "localPath": "data/media/<cat>/<arq>",
    "sha256": ..., "bytes": N} ou None em caso de falha definitiva.
    `localPath` é relativo à raiz do repo, para ser gravado direto no JSON.
    """
    if not url:
        return None

    index = _index()
    if url in index and isinstance(index[url], dict) and index[url].get("localPath"):
        local_abs = REPO_ROOT / index[url]["localPath"]
        if local_abs.exists():
            return index[url]
        # arquivo sumiu do disco (ex.: limpeza manual) -> rebaixa

    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout, stream=True)
        resp.raise_for_status()
        content = resp.content
    except Exception as exc:  # noqa: BLE001
        print(f"    AVISO: falha ao baixar {url}: {exc}")
        return None

    sha256 = hashlib.sha256(content).hexdigest()
    by_hash = _hash_by_content(index)
    if sha256 in by_hash:
        existing_local = by_hash[sha256]
        entry = {
            "url": url,
            "localPath": existing_local,
            "sha256": sha256,
            "bytes": len(content),
        }
        index[url] = entry
        _save_index(index)
        return entry

    parsed = urlparse(url)
    basename = _sanitize_filename(os.path.basename(parsed.path) or "arquivo")
    if "." not in basename:
        ext = mimetypes.guess_extension(resp.headers.get("Content-Type", "").split(";")[0].strip()) or ""
        basename = basename + ext

    cat_dir = MEDIA_ROOT / category
    cat_dir.mkdir(parents=True, exist_ok=True)
    dest = cat_dir / basename
    if dest.exists():
        # nome igual, conteúdo diferente -> desambigua com sufixo de hash
        stem, ext = os.path.splitext(basename)
        dest = cat_dir / f"{stem}-{sha256[:8]}{ext}"

    dest.write_bytes(content)

    local_rel = str(dest.relative_to(REPO_ROOT))
    entry = {
        "url": url,
        "localPath": local_rel,
        "sha256": sha256,
        "bytes": len(content),
    }
    index[url] = entry
    _save_index(index)
    return entry


def flush_index() -> None:
    if _INDEX_CACHE is not None:
        _save_index(_INDEX_CACHE)
