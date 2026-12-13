"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAdminAuth } from "../../AdminAuthContext";
import RichTextEditor from "../RichTextEditor";
import { API_URL, fetchPosts, type AdminPost } from "../adminPosts";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import styles from "../noticias.module.css";

export default function EditarNoticiaPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);

  const [post, setPost] = useState<AdminPost | null>(null);
  const [content, setContent] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [summary, setSummary] = useState("");
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    void (async () => {
      try {
        const authToken = await user.getIdToken();
        setToken(authToken);
        const data = await fetchPosts(authToken);
        const found = data.find((item) => item.id === id);
        if (!found) throw new Error("Notícia não encontrada");
        setPost(found);
        setContent(found.contentHtml);
        setSubtitle(found.subtitle ?? "");
        setSummary(found.summary ?? "");
      } catch {
        setFeedback("Não foi possível carregar esta notícia.");
      }
    })();
  }, [user, isAdmin, id]);

  async function save() {
    if (!user || !post) return;
    setSaving(true);
    setFeedback(null);
    try {
      const authToken = await user.getIdToken();
      const contentResponse = await fetch(`${API_URL}/api/admin/posts/${post.id}/content`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ contentHtml: content }),
      });

      // Subtítulo só é editável em notícias criadas pelo admin (custom-*);
      // posts legados do scraping não têm onde persistir esse campo no backend.
      const metaPayload: { summary: string; subtitle?: string } = { summary: summary.trim() };
      if (post.id.startsWith("custom-")) {
        metaPayload.subtitle = subtitle.trim();
      }
      const metaResponse = await fetch(`${API_URL}/api/admin/posts/${post.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(metaPayload),
      });

      setFeedback(contentResponse.ok && metaResponse.ok ? "Conteúdo salvo." : "Erro ao salvar o conteúdo.");
    } catch {
      setFeedback("Erro de conexão ao salvar.");
    } finally {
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
          <h1 className={styles.title}>{post?.title ?? "Editar notícia"}</h1>
          <p className={styles.hint}>Somente o conteúdo desta notícia é editado nesta janela.</p>
        </div>
        <Link className={styles.secondaryButton} href="/admin/noticias">Voltar à lista</Link>
      </div>

      {post && (
        <nav className={styles.flowNav} aria-label="Fluxos de notícias">
          <Link href="/admin/noticias">1. Lista de notícias</Link>
          <span className={styles.flowNavActive}>2. Editar notícia</span>
          <Link href={`/admin/noticias/${encodeURIComponent(post.id)}/relacionadas`}>
            3. Relacionar notícias
          </Link>
        </nav>
      )}

      {feedback && !post && <p className={styles.error} role="alert">{feedback}</p>}

      {post && (
        <section className={styles.card}>
          {post.id.startsWith("custom-") && (
            <label className={styles.fieldLabel}>
              Subtítulo
              <input
                className={styles.textInput}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Linha de apoio exibida abaixo do título"
              />
            </label>
          )}
          <label className={styles.fieldLabel}>
            Resumo
            <textarea
              className={styles.textInput}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Resumo curto exibido na listagem/compartilhamento (1-2 frases)"
              rows={3}
            />
          </label>
          <RichTextEditor value={content} token={token} onChange={setContent} />
          <div className={styles.saveRow}>
            <button
              className={styles.primaryButton}
              type="button"
              onClick={() => void save()}
              disabled={saving}
            >
              {saving ? "Salvando…" : "Salvar conteúdo"}
            </button>
            {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
          </div>
        </section>
      )}
    </div>
  );
}
