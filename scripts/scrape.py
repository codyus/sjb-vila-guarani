#!/usr/bin/env python3
"""
Extrai conteúdo do site atual da Paróquia São João Batista da Vila Guarani
(https://saojoaobatistavilaguarani.com.br/) e grava em data/extracted.json.

O formato de saída é organizado por "coleção" (lista de documentos com "id"),
pensado para facilitar uma futura importação no Firestore do admin novo
(cada chave de topo pode mapear 1:1 para uma collection; cada item da lista
mapeia para um documento).

Uso:
    python3 scripts/scrape.py
"""
from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

BASE_URL = "https://saojoaobatistavilaguarani.com.br"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; sjb-extractor/1.0)"}
OUTPUT_PATH = Path(__file__).resolve().parent.parent / "data" / "extracted.json"

# Páginas de pastorais listadas em /pastorais/. Mantidas explícitas (em vez de
# descobertas dinamicamente a cada execução) para que o scraper seja estável
# mesmo se o menu mudar de ordem; atualize esta lista se novas pastorais forem
# criadas no site atual.
PASTORAL_LINKS = [
    ("acao-social", "https://saojoaobatistavilaguarani.com.br/pastorais/acao-social/"),
    ("ecc-encontro-de-casais-em-cristo", "https://saojoaobatistavilaguarani.com.br/pastorais/ecc-encontro-de-casais-em-cristo/"),
    ("catequese", "https://saojoaobatistavilaguarani.com.br/pastorais/catequese/"),
    ("pastoral-da-crisma", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-da-crisma/"),
    ("iniciacao-a-vida-crista-catequese-adultos", "https://saojoaobatistavilaguarani.com.br/iniciacao-a-vida-crista-catequese-adultos/"),
    ("pastoral-do-batismo", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-do-batismo/"),
    ("pascom-pastoral-da-comunicacao", "https://saojoaobatistavilaguarani.com.br/pastorais/pascom-pastoral-da-comunicacao/"),
    ("pastoral-da-crianca", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-da-crianca/"),
    ("pastoral-do-dizimo", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-do-dizimo/"),
    ("pastoral-familiar", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-familiar/"),
    ("pastoral-da-liturgia", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-da-liturgia/"),
    ("pastoral-da-musica", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-da-musica/"),
    ("mesc-ministros-extraordinarios-da-santa-comunhao", "https://saojoaobatistavilaguarani.com.br/pastorais/mesc-ministros-extraordinarios-da-santa-comunhao/"),
    ("campanha-da-mae-peregrina", "https://saojoaobatistavilaguarani.com.br/pastorais/campanha-da-mae-peregrina/"),
    ("legiao-de-maria", "https://saojoaobatistavilaguarani.com.br/pastorais/legiao-de-maria/"),
    ("jb-teen", "https://saojoaobatistavilaguarani.com.br/pastorais/jb-teen/"),
    ("setor-juventude", "https://saojoaobatistavilaguarani.com.br/pastorais/setor-juventude/"),
    ("tecelas-do-amor-maior", "https://saojoaobatistavilaguarani.com.br/pastorais/tecelas-do-amor-maior/"),
    ("pastoral-dos-vicentinos", "https://saojoaobatistavilaguarani.com.br/pastorais/pastoral-dos-vicentinos/"),
    ("terco-dos-homens", "https://saojoaobatistavilaguarani.com.br/pastorais/terco-dos-homens/"),
    ("apostolado-da-oracao", "https://saojoaobatistavilaguarani.com.br/pastorais/apostolado-da-oracao/"),
    ("oficina-de-oracao-e-vida", "https://saojoaobatistavilaguarani.com.br/oficina-de-oracao-e-vida/"),
    ("comunidade-nossa-senhora-da-esperanca", "https://saojoaobatistavilaguarani.com.br/pastorais/comunidade-nossa-senhora-da-esperanca/"),
    ("renovacao-carismatica-catolica-rcc", "https://saojoaobatistavilaguarani.com.br/pastorais/renovacao-carismatica-catolica-rcc/"),
    ("projeto-bazar-solidario", "https://saojoaobatistavilaguarani.com.br/projeto-bazar-solidario/"),
]


def fetch(url: str) -> BeautifulSoup:
    resp = requests.get(url, headers=HEADERS, timeout=30)
    resp.raise_for_status()
    return BeautifulSoup(resp.text, "lxml")


def normalize_image_url(src: str | None) -> str | None:
    if not src:
        return None
    url = urljoin(BASE_URL, src)
    return url.replace("http://", "https://", 1) if url.startswith("http://") else url


def extract_home(soup: BeautifulSoup) -> dict:
    # O tema (WordPress + Revolution Slider + plugins de slider) renderiza o
    # conteúdo relevante fora de um único container previsível; em vez de
    # restringir a um seletor de "área de conteúdo", opera no documento
    # inteiro e exclui apenas header/footer/nav (menu, rodapé institucional).
    for tag in soup.select("header, footer, nav"):
        tag.decompose()

    # Banners do topo: Revolution Slider. No HTML estático (antes do JS do
    # plugin rodar), cada slide é um <li> dentro de ul > .rev_slider, sem as
    # classes `tp-revslider-slidesli` (adicionadas em runtime). A imagem
    # "rev-slidebg" costuma ser um placeholder transparente; a imagem real
    # do slide é a primeira <img> do slide que não seja esse placeholder.
    banners = []
    seen_banner_imgs = set()
    for li in soup.select(".rev_slider ul > li"):
        real_img = None
        for img in li.find_all("img"):
            src = img.get("src") or ""
            if "transparent.png" in src:
                continue
            real_img = img
            break
        img_url = normalize_image_url(real_img.get("src") if real_img else None)
        if img_url and img_url not in seen_banner_imgs:
            seen_banner_imgs.add(img_url)
            banners.append({
                "id": f"banner-{len(banners) + 1}",
                "imageUrl": img_url,
                "order": len(banners) + 1,
            })

    # Carrosséis de imagens (swiper) fora do banner principal.
    carousels = []
    for i, slider in enumerate(soup.select(".sc_slider.swiper-slider-container"), start=1):
        imgs = []
        seen = set()
        for img in slider.find_all("img"):
            url = normalize_image_url(img.get("src"))
            if url and url not in seen:
                seen.add(url)
                imgs.append(url)
        if imgs:
            carousels.append({
                "id": f"carousel-{i}",
                "images": imgs,
            })

    # Textos gerais da home (headings h1-h6 + parágrafos de corpo).
    headings = []
    for h in soup.find_all(re.compile(r"^h[1-6]$")):
        text = h.get_text(" ", strip=True)
        if text:
            headings.append(text)

    paragraphs = []
    for p in soup.find_all("p"):
        text = p.get_text(" ", strip=True)
        if len(text) > 5:
            paragraphs.append(text)

    # Seção "Horário das Missas": heading específico (h1-h6) + os headings de
    # escala que aparecem associados a ela no layout atual do site.
    horario_title = None
    horario_schedule = []
    for h in soup.find_all(re.compile(r"^h[1-6]$")):
        text = h.get_text(" ", strip=True)
        if re.search(r"hor[áa]rio.*missa", text, re.IGNORECASE):
            horario_title = text
            break

    for h in soup.find_all(re.compile(r"^h[1-6]$")):
        text = h.get_text(" ", strip=True)
        if re.search(r"hora|s[áa]bado|domingo|feira", text, re.IGNORECASE) and text != horario_title:
            horario_schedule.append(text)

    return {
        "id": "home",
        "banners": banners,
        "carousels": carousels,
        "headings": headings,
        "paragraphs": paragraphs,
        "horarioMissas": {
            "title": horario_title,
            "schedule": horario_schedule,
        },
        "sourceUrl": BASE_URL + "/",
    }


def extract_missa_presencial() -> dict:
    url = f"{BASE_URL}/missa-presencial/"
    soup = fetch(url)
    entry = soup.select_one(".entry-content, .post_content, article, #content")
    title_el = soup.select_one("h1.post_title, .post_title, h1")
    title = title_el.get_text(" ", strip=True) if title_el else "Missa Presencial"
    body = entry.get_text("\n", strip=True) if entry else ""
    images = []
    if entry:
        for img in entry.find_all("img"):
            img_url = normalize_image_url(img.get("src"))
            if img_url:
                images.append(img_url)
    return {
        "id": "missa-presencial",
        "title": title,
        "body": body,
        "images": images,
        "sourceUrl": url,
    }


def extract_pastoral(slug: str, url: str) -> dict:
    soup = fetch(url)
    title_el = soup.select_one("h1.post_title, .post_title, h1")
    title = title_el.get_text(" ", strip=True) if title_el else slug
    entry = soup.select_one(".entry-content, .post_content, article, #content")
    description = ""
    images = []
    if entry:
        # remove o próprio título do corpo do texto, se vier duplicado
        text = entry.get_text("\n", strip=True)
        lines = [ln for ln in text.split("\n") if ln.strip() and ln.strip() != title]
        description = "\n".join(lines).strip()
        for img in entry.find_all("img"):
            img_url = normalize_image_url(img.get("src"))
            if img_url:
                images.append(img_url)
    return {
        "id": slug,
        "title": title,
        "description": description,
        "images": images,
        "sourceUrl": url,
    }


def main() -> int:
    print("Extraindo home...", file=sys.stderr)
    home_soup = fetch(BASE_URL + "/")
    home = extract_home(home_soup)

    print("Extraindo Missa Presencial...", file=sys.stderr)
    missa = extract_missa_presencial()

    print(f"Extraindo {len(PASTORAL_LINKS)} pastorais...", file=sys.stderr)
    pastorais = []
    for slug, url in PASTORAL_LINKS:
        try:
            pastorais.append(extract_pastoral(slug, url))
            print(f"  ok: {slug}", file=sys.stderr)
        except Exception as exc:  # noqa: BLE001
            print(f"  ERRO em {slug} ({url}): {exc}", file=sys.stderr)
        time.sleep(0.3)  # delay cortês entre requisições

    result = {
        "home": home,
        "missaPresencial": missa,
        "pastorais": pastorais,
        "meta": {
            "sourceSite": BASE_URL,
            "extractedPastoraisCount": len(pastorais),
        },
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Gravado em {OUTPUT_PATH}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
