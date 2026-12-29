"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAdminAuth } from "../../AdminAuthContext";
import RichTextEditor from "../RichTextEditor";
import { API_URL, fetchPosts, type AdminPost } from "../adminPosts";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { canonicalUrl } from "@/lib/seo";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "../noticias.module.css";

export default function EditarNoticiaPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);

  const [post, setPost] = useState<AdminPost | null>(null);
  const [fetching, setFetching] = useState(true);
  const [content, setContent] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [summary, setSummary] = useState("");
  const [slug, setSlug] = useState("");
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { others } = useEditingPresence("post", id);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<{ updatedBy?: string; updatedAt?: string }>();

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
        setSlug(found.slug);
      } catch {
        setFeedback("Não foi possível carregar esta notícia.");
      } finally {
        setFetching(false);
      }
    })();
  }, [user, isAdmin, id]);

  async function save() {
    if (!user || !post) return;
    setSaving(true);
    setFeedback(null);
    try {
      const authToken = await user.getIdToken();
      const contentResponse = await runConflictAwareRequest(() =>
        fetch(`${API_URL}/api/admin/posts/${post.id}/content`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ contentHtml: content, expectedUpdatedAt: post.contentUpdatedAt }),
        })
      );
      if (!contentResponse) return;

      // Subtítulo e slug só são editáveis em notícias criadas pelo admin
      // (custom-*); posts legados do scraping não têm onde persistir esses
      // campos no backend.
      const metaPayload: { summary: string; subtitle?: string; slug?: string; expectedUpdatedAt?: string | null } = {
        summary: summary.trim(),
        expectedUpdatedAt: post.metaUpdatedAt,
      };
      if (post.id.startsWith("custom-")) {
        metaPayload.subtitle = subtitle.trim();
        if (slug.trim() && slug.trim() !== post.slug) {
          metaPayload.slug = slug.trim();
        }
      }
      const metaResponse = await runConflictAwareRequest(() =>
        fetch(`${API_URL}/api/admin/posts/${post.id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(metaPayload),
        })
      );
      if (!metaResponse) return;

      if (contentResponse.ok && metaResponse.ok) {
        const metaResult = (await metaResponse.json()) as { slug?: string };
        if (metaResult.slug) {
          // O backend pode ter ajustado o slug digitado (normalização e/ou
          // sufixo -2, -3... por colisão) — refletimos o valor real salvo.
          setSlug(metaResult.slug);
          setPost((current) => (current ? { ...current, slug: metaResult.slug! } : current));
          setFeedback(
            metaResult.slug === slug.trim()
              ? "Conteúdo salvo."
              : `Conteúdo salvo. O slug ficou como "${metaResult.slug}" (já existia outro igual ao digitado).`
          );
        } else {
          setFeedback("Conteúdo salvo.");
        }
        // Recarrega para capturar os novos updatedAt (necessários para o próximo save sem conflito).
        const refreshed = await fetchPosts(authToken);
        const refreshedPost = refreshed.find((item) => item.id === post.id);
        if (refreshedPost) setPost(refreshedPost);
      } else {
        setFeedback("Erro ao salvar o conteúdo.");
      }
    } catch {
      setFeedback("Erro de conexão ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish() {
    if (!user || !post) return;
    const published = !post.published;
    setPublishing(true);
    setFeedback(null);
    try {
      const authToken = await user.getIdToken();
      const response = await fetch(`${API_URL}/api/admin/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ published }),
      });
      if (!response.ok) {
        setFeedback("Erro ao alterar a publicação.");
        return;
      }
      setPost((current) => (current ? { ...current, published } : current));
      setFeedback(published ? "Notícia publicada." : "Notícia despublicada (voltou a ser rascunho).");
    } catch {
      setFeedback("Erro de conexão ao alterar a publicação.");
    } finally {
      setPublishing(false);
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

      <EditingPresenceBanner others={others} />

      {fetching && <AdminPageSkeleton showHeading={false} rows={4} />}

      {post && (
        <section className={styles.card}>
          <div className={styles.publishRow}>
            <span className={post.published ? styles.badgePublished : styles.badgeDraft}>
              {post.published ? "Publicada" : "Rascunho (não publicada)"}
            </span>
            <button
              className={styles.secondaryButton}
              type="button"
              onClick={() => void togglePublish()}
              disabled={publishing}
            >
              {publishing ? "Aguarde…" : post.published ? "Despublicar" : "Publicar"}
            </button>
            {post.previewToken && (
              <a
                className={styles.secondaryButton}
                href={canonicalUrl(`/acontece-na-paroquia/${post.slug}`) + `?preview=${post.previewToken}`}
                target="_blank"
                rel="noreferrer"
              >
                Visualizar no site
              </a>
            )}
          </div>
          <p className={styles.hint}>
            {post.published
              ? "Publicada: já aparece no site para qualquer visitante."
              : "Rascunho: só aparece para quem abrir o link de prévia acima. Publique quando estiver pronta."}
          </p>

          {post.id.startsWith("custom-") && (
            <>
              <label className={styles.fieldLabel}>
                Subtítulo
                <input
                  className={styles.textInput}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Linha de apoio exibida abaixo do título"
                />
              </label>
              <label className={styles.fieldLabel}>
                Slug (parte final da URL)
                <input
                  className={styles.textInput}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="identificador-da-noticia-na-url"
                />
              </label>
              <p className={styles.hint}>
                Ao trocar o slug e salvar, o link antigo continua funcionando: quem acessá-lo é
                redirecionado automaticamente para a nova URL. Se o slug digitado já existir em
                outra notícia, um número é acrescentado no final (ex.: -2, -3...).
              </p>
            </>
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

      {conflict && (
        <ConflictModal
          updatedBy={conflict.latest.updatedBy}
          updatedAt={conflict.latest.updatedAt}
          onReload={async () => {
            dismissConflict();
            if (!user) return;
            const authToken = await user.getIdToken();
            const data = await fetchPosts(authToken);
            const found = data.find((item) => item.id === id);
            if (found) {
              setPost(found);
              setContent(found.contentHtml);
              setSubtitle(found.subtitle ?? "");
              setSummary(found.summary ?? "");
              setSlug(found.slug);
            }
          }}
          onCancel={dismissConflict}
        />
      )}
    </div>
  );
}
