"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../../AdminAuthContext";
import RichTextEditor from "../RichTextEditor";
import { API_URL, type AdminPost } from "../adminPosts";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import styles from "../noticias.module.css";

export default function NovaNoticiaPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [author, setAuthor] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    void user.getIdToken().then(setToken);
  }, [user, isAdmin]);

  async function upload(file: File) {
    if (!user) return;
    setUploading(true);
    setFeedback(null);
    const form = new FormData();
    form.append("file", file);
    form.append("entityPrefix", "posts");
    try {
      const response = await fetch(`${API_URL}/api/admin/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
        body: form,
      });
      if (!response.ok) throw new Error();
      setImage(((await response.json()) as { url: string }).url);
    } catch {
      setFeedback("Não foi possível enviar a foto de capa.");
    } finally {
      setUploading(false);
    }
  }

  async function create() {
    if (!user || !title.trim()) {
      setFeedback("Informe um título para a notícia.");
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const authToken = await user.getIdToken();
      const response = await fetch(`${API_URL}/api/admin/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          subtitle: subtitle.trim() || undefined,
          author: author.trim() || undefined,
          image,
        }),
      });
      if (!response.ok) throw new Error();
      const created = (await response.json()) as AdminPost;

      // Já grava o corpo (editor rico) na mesma etapa, em vez de deixar
      // um segundo passo manual — pedido do Alexandre em 12/12/2026.
      if (content.trim()) {
        await fetch(`${API_URL}/api/admin/posts/${created.id}/content`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ contentHtml: content }),
        });
      }

      router.replace(`/admin/noticias/${encodeURIComponent(created.id)}`);
    } catch {
      setFeedback("Não foi possível criar a notícia.");
      setSaving(false);
    }
  }

  if (loading || !user || isAdmin !== true) {
    return <AdminPageSkeleton />;
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Fluxo 2 de 3</p>
          <h1 className={styles.title}>Adicionar notícia</h1>
          <p className={styles.hint}>
            Título, subtítulo, autor, capa e o texto completo (com imagens no corpo) são criados juntos aqui.
            A notícia começa como rascunho — depois de criar, use o botão "Publicar" na tela de edição
            para ela aparecer no site.
          </p>
        </div>
        <Link className={styles.secondaryButton} href="/admin/noticias">Voltar à lista</Link>
      </div>

      <nav className={styles.flowNav} aria-label="Fluxos de notícias">
        <Link href="/admin/noticias">1. Lista de notícias</Link>
        <span className={styles.flowNavActive}>2. Adicionar/editar</span>
        <span>3. Relacionar (após criar)</span>
      </nav>

      <section className={`${styles.card} ${styles.narrowCard}`}>
        <label className={styles.fieldLabel}>
          Título
          <input
            className={styles.textInput}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título da notícia"
          />
        </label>

        <label className={styles.fieldLabel}>
          Subtítulo (opcional)
          <input
            className={styles.textInput}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Linha de apoio exibida abaixo do título"
          />
        </label>

        <label className={styles.fieldLabel}>
          Autor / assinatura (opcional)
          <input
            className={styles.textInput}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Nome de quem assina a notícia"
          />
        </label>

        <label className={styles.fieldLabel}>
          Foto de capa (opcional)
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
          />
        </label>

        {uploading && <p className={styles.hint}>Enviando imagem…</p>}
        {image && <img src={image} alt="Prévia da capa" className={styles.coverPreview} />}

        <label className={styles.fieldLabel}>
          Texto da notícia
          <RichTextEditor value={content} token={token} onChange={setContent} />
        </label>

        <div className={styles.saveRow}>
          <button
            className={styles.primaryButton}
            type="button"
            onClick={() => void create()}
            disabled={saving || uploading}
          >
            {saving ? "Criando…" : "Criar notícia"}
          </button>
          <Link className={styles.secondaryButton} href="/admin/noticias">Cancelar</Link>
        </div>
        {feedback && <p className={styles.error}>{feedback}</p>}
      </section>
    </div>
  );
}
