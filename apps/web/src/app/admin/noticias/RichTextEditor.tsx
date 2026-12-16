"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./noticias.module.css";

interface RichTextEditorProps {
  value: string;
  token: string;
  onChange: (value: string) => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

const HEADING_OPTIONS = [
  { label: "Parágrafo", value: "P" },
  { label: "Título 1", value: "H1" },
  { label: "Título 2", value: "H2" },
  { label: "Título 3", value: "H3" },
];

/** Ícones em SVG inline (sem dependências) para um visual próximo do Word. */
const Icon = {
  undo: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 7 4 12l5 5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 12h10a6 6 0 1 1 0 12h-1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  redo: (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M15 7l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 12H10a6 6 0 1 0 0 12h1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  bold: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
      <path d="M7 4h6.5a4 4 0 0 1 2.45 7.15A4.5 4.5 0 0 1 14 20H7V4zm3 3v4.5h3a2.25 2.25 0 0 0 0-4.5h-3zm0 7.5V17h3.5a2.25 2.25 0 0 0 0-4.5H10z" />
    </svg>
  ),
  italic: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
      <path d="M10 4h8v2h-2.6l-3.2 12H15v2H7v-2h2.6l3.2-12H10V4z" />
    </svg>
  ),
  underline: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 4v7a6 6 0 0 0 12 0V4" strokeLinecap="round" />
      <path d="M5 20h14" strokeLinecap="round" />
    </svg>
  ),
  strike: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 12h14" strokeLinecap="round" />
      <path d="M8 6c0-1.5 1.8-2.5 4-2.5s4 1 4 2.5" strokeLinecap="round" />
      <path d="M16 18c0 1.5-1.8 2.5-4 2.5s-4-1-4-2.5" strokeLinecap="round" />
    </svg>
  ),
  alignLeft: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 6h16M4 12h10M4 18h14" strokeLinecap="round" />
    </svg>
  ),
  alignCenter: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 6h16M7 12h10M5 18h14" strokeLinecap="round" />
    </svg>
  ),
  alignRight: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 6h16M10 12h10M6 18h14" strokeLinecap="round" />
    </svg>
  ),
  bulletList: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="5" cy="6" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="5" cy="18" r="1.2" fill="currentColor" stroke="none" />
      <path d="M9 6h11M9 12h11M9 18h11" strokeLinecap="round" />
    </svg>
  ),
  orderedList: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 6h11M9 12h11M9 18h11" strokeLinecap="round" />
      <text x="2" y="8" fontSize="6" fill="currentColor" stroke="none">1</text>
      <text x="2" y="14" fontSize="6" fill="currentColor" stroke="none">2</text>
      <text x="2" y="20" fontSize="6" fill="currentColor" stroke="none">3</text>
    </svg>
  ),
  quote: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
      <path d="M7 6c-2.2 0-4 1.8-4 4v8h7v-7H6c0-1.1.9-2 2-2h.5V6H7zm10 0c-2.2 0-4 1.8-4 4v8h7v-7h-4c0-1.1.9-2 2-2h.5V6H17z" />
    </svg>
  ),
  link: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 15l6-6" strokeLinecap="round" />
      <path d="M11 6l1.3-1.3a3.5 3.5 0 0 1 5 5L16 11" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 18l-1.3 1.3a3.5 3.5 0 0 1-5-5L8 13" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  image: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <circle cx="9" cy="10" r="1.5" fill="currentColor" stroke="none" />
      <path d="M5 17l5-5 3.5 3.5L18 11l1 1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  clear: (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 5l14 14M11 5h8M5 19h8" strokeLinecap="round" />
    </svg>
  ),
  trash: (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0-1 13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

interface ContentImage {
  src: string;
}

function extractImages(html: string): ContentImage[] {
  if (typeof window === "undefined") return [];
  const container = document.createElement("div");
  container.innerHTML = html;
  const imgs = Array.from(container.querySelectorAll("img"));
  const seen = new Set<string>();
  const result: ContentImage[] = [];
  for (const img of imgs) {
    const src = img.getAttribute("src") ?? "";
    if (!src || seen.has(src)) continue;
    seen.add(src);
    result.push({ src });
  }
  return result;
}

export default function RichTextEditor({ value, token, onChange }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [activeStates, setActiveStates] = useState<Record<string, boolean>>({});
  const [currentBlock, setCurrentBlock] = useState("P");

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  const images = useMemo(() => extractImages(value), [value]);

  const refreshToolbarState = useCallback(() => {
    if (typeof document === "undefined") return;
    try {
      setActiveStates({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        strikeThrough: document.queryCommandState("strikeThrough"),
        insertUnorderedList: document.queryCommandState("insertUnorderedList"),
        insertOrderedList: document.queryCommandState("insertOrderedList"),
        justifyLeft: document.queryCommandState("justifyLeft"),
        justifyCenter: document.queryCommandState("justifyCenter"),
        justifyRight: document.queryCommandState("justifyRight"),
      });
      const block = document.queryCommandValue("formatBlock")?.toUpperCase() || "P";
      setCurrentBlock(["H1", "H2", "H3"].includes(block) ? block : "P");
    } catch {
      // queryCommandState pode lançar fora de um documento com foco; ignora.
    }
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", refreshToolbarState);
    return () => document.removeEventListener("selectionchange", refreshToolbarState);
  }, [refreshToolbarState]);

  function exec(command: string, commandValue?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    onChange(editorRef.current?.innerHTML ?? "");
    refreshToolbarState();
  }

  function insertLink() {
    const url = window.prompt("Endereço do link (https://...)");
    if (!url) return;
    exec("createLink", url);
  }

  async function uploadImage(file: File) {
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    form.append("entityPrefix", "posts");
    try {
      const response = await fetch(`${API_URL}/api/admin/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!response.ok) throw new Error("Falha no upload");
      const { url } = (await response.json()) as { url: string };
      editorRef.current?.focus();
      document.execCommand("insertImage", false, url);
      onChange(editorRef.current?.innerHTML ?? "");
    } catch {
      window.alert("Não foi possível inserir a imagem.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function removeImage(src: string) {
    if (!editorRef.current) return;
    if (!window.confirm("Remover esta imagem do conteúdo da notícia?")) return;
    const imgs = editorRef.current.querySelectorAll("img");
    imgs.forEach((img) => {
      if (img.getAttribute("src") === src) {
        img.remove();
      }
    });
    onChange(editorRef.current.innerHTML ?? "");
  }

  return (
    <div className={styles.richEditor}>
      <div className={styles.toolbar} role="toolbar" aria-label="Formatação do texto">
        <div className={styles.toolbarGroup}>
          <button type="button" title="Desfazer" onClick={() => exec("undo")}>{Icon.undo}</button>
          <button type="button" title="Refazer" onClick={() => exec("redo")}>{Icon.redo}</button>
        </div>

        <div className={styles.toolbarDivider} />

        <select
          className={styles.headingSelect}
          value={currentBlock}
          title="Estilo do parágrafo"
          onChange={(event) => exec("formatBlock", `<${event.target.value}>`)}
        >
          {HEADING_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <div className={styles.toolbarDivider} />

        <div className={styles.toolbarGroup}>
          <button
            type="button"
            title="Negrito"
            className={activeStates.bold ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("bold")}
          >
            {Icon.bold}
          </button>
          <button
            type="button"
            title="Itálico"
            className={activeStates.italic ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("italic")}
          >
            {Icon.italic}
          </button>
          <button
            type="button"
            title="Sublinhado"
            className={activeStates.underline ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("underline")}
          >
            {Icon.underline}
          </button>
          <button
            type="button"
            title="Tachado"
            className={activeStates.strikeThrough ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("strikeThrough")}
          >
            {Icon.strike}
          </button>
        </div>

        <div className={styles.toolbarDivider} />

        <div className={styles.toolbarGroup}>
          <button
            type="button"
            title="Alinhar à esquerda"
            className={activeStates.justifyLeft ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("justifyLeft")}
          >
            {Icon.alignLeft}
          </button>
          <button
            type="button"
            title="Centralizar"
            className={activeStates.justifyCenter ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("justifyCenter")}
          >
            {Icon.alignCenter}
          </button>
          <button
            type="button"
            title="Alinhar à direita"
            className={activeStates.justifyRight ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("justifyRight")}
          >
            {Icon.alignRight}
          </button>
        </div>

        <div className={styles.toolbarDivider} />

        <div className={styles.toolbarGroup}>
          <button
            type="button"
            title="Lista com marcadores"
            className={activeStates.insertUnorderedList ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("insertUnorderedList")}
          >
            {Icon.bulletList}
          </button>
          <button
            type="button"
            title="Lista numerada"
            className={activeStates.insertOrderedList ? styles.toolbarButtonActive : undefined}
            onClick={() => exec("insertOrderedList")}
          >
            {Icon.orderedList}
          </button>
          <button type="button" title="Citação" onClick={() => exec("formatBlock", "<blockquote>")}>
            {Icon.quote}
          </button>
        </div>

        <div className={styles.toolbarDivider} />

        <div className={styles.toolbarGroup}>
          <button type="button" title="Inserir link" onClick={insertLink}>
            {Icon.link}
          </button>
          <button type="button" title="Inserir imagem" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? "…" : Icon.image}
          </button>
          <button type="button" title="Limpar formatação" onClick={() => exec("removeFormat")}>
            {Icon.clear}
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void uploadImage(file);
          }}
        />
      </div>
      <div
        ref={editorRef}
        className={styles.richContent}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label="Conteúdo da notícia"
        onInput={() => {
          onChange(editorRef.current?.innerHTML ?? "");
          refreshToolbarState();
        }}
        onKeyUp={refreshToolbarState}
        onMouseUp={refreshToolbarState}
      />

      <div className={styles.imageGallery}>
        <h4 className={styles.imageGalleryTitle}>
          Imagens no conteúdo {images.length > 0 ? `(${images.length})` : ""}
        </h4>
        {images.length === 0 ? (
          <p className={styles.imageGalleryEmpty}>Nenhuma imagem inserida nesta notícia ainda.</p>
        ) : (
          <div className={styles.imageGalleryGrid}>
            {images.map((image) => (
              <div key={image.src} className={styles.imageGalleryItem}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.src}
                  alt="Miniatura de imagem inserida no conteúdo da notícia"
                  className={styles.imageGalleryThumb}
                />
                <button
                  type="button"
                  className={styles.imageGalleryDelete}
                  title="Apagar esta imagem do conteúdo"
                  onClick={() => removeImage(image.src)}
                >
                  {Icon.trash} Apagar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
