"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./noticias.module.css";

interface RichTextEditorProps {
  value: string;
  token: string;
  onChange: (value: string) => void;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export default function RichTextEditor({ value, token, onChange }: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  function exec(command: string, commandValue?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    onChange(editorRef.current?.innerHTML ?? "");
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

  return (
    <div className={styles.richEditor}>
      <div className={styles.toolbar} role="toolbar" aria-label="Formatação do texto">
        <button type="button" onClick={() => exec("bold")}>Negrito</button>
        <button type="button" onClick={() => exec("italic")}>Itálico</button>
        <button type="button" onClick={() => exec("underline")}>Sublinhado</button>
        <button type="button" onClick={() => exec("formatBlock", "<h2>")}>Título</button>
        <button type="button" onClick={() => exec("formatBlock", "<p>")}>Parágrafo</button>
        <button type="button" onClick={() => exec("insertUnorderedList")}>Lista</button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? "Enviando…" : "Inserir imagem"}
        </button>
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
        onInput={() => onChange(editorRef.current?.innerHTML ?? "")}
      />
    </div>
  );
}
