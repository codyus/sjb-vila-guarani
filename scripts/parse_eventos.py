#!/usr/bin/env python3
"""
Pós-processa data/blog_posts_eventos.json: o scraper de eventos (/evento/*)
usa o template "The Events Calendar" (tribe-events), diferente do template
de posts normais — por isso os campos `title`/`images` ficaram vazios/sem
sentido (title=null, images=só ícones de facebook/google/loading, não fotos
reais do evento). O conteúdo real (título, data, descrição) está todo
dentro de `contentText`, só precisa ser extraído com regex.

Gera data/blog_posts_eventos_parsed.json com: slug, sourceUrl, title,
dateISO, dateText, description (texto limpo), legacySlug=slug.

Uso:
    python3 scripts/parse_eventos.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
INPUT_PATH = REPO_ROOT / "data" / "blog_posts_eventos.json"
OUTPUT_PATH = REPO_ROOT / "data" / "blog_posts_eventos_parsed.json"

MESES = {
    "janeiro": 1, "fevereiro": 2, "março": 3, "abril": 4, "maio": 5, "junho": 6,
    "julho": 7, "agosto": 8, "setembro": 9, "outubro": 10, "novembro": 11, "dezembro": 12,
}

DATE_LINE_RE = re.compile(r"^(\d{1,2})\s+\d{1,2}America/Sao_Paulo\s+(\w+)\s+\d{1,2}America/Sao_Paulo\s+(\d{4})")
DATA_FIELD_RE = re.compile(r"Data\s*:\s*(\d{1,2})/(\d{1,2})/(\d{4})")


def parse_item(item: dict) -> dict | None:
    text = item.get("contentText") or ""
    lines = [l.strip() for l in text.split("\n") if l.strip()]

    date_idx = None
    date_match = None
    for i, line in enumerate(lines):
        m = DATE_LINE_RE.match(line)
        if m:
            date_idx = i
            date_match = m
            break
    if date_idx is None:
        return None

    title = None
    j = date_idx - 1
    while j >= 0 and lines[j] in ("»", "«"):
        j -= 1
    if j >= 0:
        title = lines[j]

    desc_idx = None
    for i, line in enumerate(lines):
        if line == "Description":
            desc_idx = i
            break

    description = None
    if desc_idx is not None:
        desc_lines = []
        for line in lines[desc_idx + 1:]:
            if line in ("Adicionar ao calendário", "Details", "Organizador"):
                break
            desc_lines.append(line)
        description = " ".join(desc_lines).strip() or None

    # dateISO: prioriza "Data: DD/MM/YYYY" dentro da descrição (mais confiável
    # que a linha de data do widget, que vem com o dia duplicado/bugado);
    # senão usa a linha de data do widget (dia do date_match + mês/ano).
    date_iso = None
    search_text = description or ""
    dm = DATA_FIELD_RE.search(search_text)
    if dm:
        day, month, year = int(dm.group(1)), int(dm.group(2)), int(dm.group(3))
        date_iso = f"{year:04d}-{month:02d}-{day:02d}T12:00:00.000Z"
    elif date_match:
        day = int(date_match.group(1))
        mes_nome = date_match.group(2).lower()
        year = int(date_match.group(3))
        month = MESES.get(mes_nome)
        if month:
            date_iso = f"{year:04d}-{month:02d}-{day:02d}T12:00:00.000Z"

    return {
        "slug": item["slug"],
        "sourceUrl": item["sourceUrl"],
        "title": title,
        "dateISO": date_iso,
        "description": description,
    }


def main() -> None:
    data = json.loads(INPUT_PATH.read_text(encoding="utf-8"))
    items = data["eventos"]
    parsed = []
    failed = []
    for item in items:
        result = parse_item(item)
        if result is None or not result["title"] or not result["dateISO"]:
            failed.append(item["slug"])
            continue
        parsed.append(result)

    OUTPUT_PATH.write_text(json.dumps({"eventos": parsed}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Parseados com sucesso: {len(parsed)}/{len(items)}")
    if failed:
        print(f"Falharam (title/dateISO ausente): {len(failed)}")
        for slug in failed:
            print(f"  - {slug}")


if __name__ == "__main__":
    main()
