"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import styles from "./noticias.module.css";

import { API_URL, fetchPosts, type AdminPost } from "./adminPosts";
import NewsFilters from "./NewsFilters";
import { useFilteredNews } from "./useFilteredNews";

export default function AdminNoticiasPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [fetching, setFetching] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const { filters, filteredPosts, setFilters } = useFilteredNews(posts);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    void (async () => {
      try {
        setPosts(await fetchPosts(await user.getIdToken()));
      } catch {
        setFeedback("Não foi possível carregar as notícias.");
      } finally {
        setFetching(false);
      }
    })();
  }, [user, isAdmin]);

  async function toggleHidden(post: AdminPost) {
    if (!user) return;
    const hidden = !post.hidden;
    try {
      const response = await fetch(`${API_URL}/api/admin/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ hidden }),
      });
      if (!response.ok) {
        setFeedback("Erro ao alterar a visibilidade.");
        return;
      }
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, hidden } : item));
    } catch {
      setFeedback("Erro ao alterar a visibilidade.");
    }
  }

  async function trash(post: AdminPost) {
    if (!user) return;
    if (!window.confirm(`Excluir "${post.title}"? Vai para a lixeira por 7 dias antes de ser apagada de vez.`)) return;
    try {
      const response = await fetch(`${API_URL}/api/admin/posts/${post.id}/trash`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
      });
      if (!response.ok) {
        setFeedback("Erro ao excluir a notícia.");
        return;
      }
      setPosts((current) => current.filter((item) => item.id !== post.id));
    } catch {
      setFeedback("Erro ao excluir a notícia.");
    }
  }

  if (loading || !user || isAdmin !== true) return <AdminPageSkeleton />;

  return (
    <div className={styles.wrapper}>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Administração de conteúdo</p>
          <h1 className={styles.title}>Notícias</h1>
          <p className={styles.hint}>A lista, o editor e os relacionamentos agora ficam em janelas separadas.</p>
        </div>
        <div className={styles.rowActions}>
          <Link className={styles.secondaryButton} href="/admin/noticias/lixeira">Lixeira</Link>
          <Link className={styles.primaryButton} href="/admin/noticias/nova">+ Nova notícia</Link>
        </div>
      </div>

      <nav className={styles.flowNav} aria-label="Fluxos de notícias">
        <span className={styles.flowNavActive}>1. Lista de notícias</span>
        <Link href="/admin/noticias/nova">2. Adicionar/editar</Link>
        <span>3. Relacionar (a partir da seleção)</span>
      </nav>

      {feedback && <p className={styles.error} role="alert">{feedback}</p>}

      <section className={styles.card} aria-label="Filtros e lista de notícias">
        <NewsFilters
          {...filters}
          onQueryChange={(query) => setFilters((current) => ({ ...current, query }))}
          onFromDateChange={(fromDate) => setFilters((current) => ({ ...current, fromDate }))}
          onToDateChange={(toDate) => setFilters((current) => ({ ...current, toDate }))}
          onStatusChange={(status) => setFilters((current) => ({ ...current, status }))}
          onPublishStatusChange={(publishStatus) => setFilters((current) => ({ ...current, publishStatus }))}
        />

        <div className={styles.cardHeader}>
          <h2 className={styles.sectionTitle}>Todas as notícias</h2>
          {!fetching && (
            <span className={styles.counter}>
              {filteredPosts.length} de {posts.filter((p) => !p.deletedAtMs).length} item(ns)
            </span>
          )}
        </div>

        {fetching ? (
          <AdminPageSkeleton showHeading={false} rows={4} />
        ) : (
        <div className={styles.postList}>
          {filteredPosts.map((post) => (
            <article key={post.id} className={styles.postRow}>
              <div className={styles.postThumb}>
                {post.image ? <img src={post.image} alt={`Foto de capa da notícia "${post.title}"`} /> : <span>sem foto</span>}
              </div>
              <div className={styles.postInfo}>
                <h3>{post.title}</h3>
                <p>
                  {post.dateText} · {post.relatedIds.length} relacionada(s)
                  {post.hidden ? " · oculto" : ""}
                  {post.published ? "" : " · rascunho (não publicado)"}
                </p>
              </div>
              <div className={styles.rowActions}>
                <Link className={styles.secondaryButton} href={`/admin/noticias/${encodeURIComponent(post.id)}`}>Editar</Link>
                <Link className={styles.secondaryButton} href={`/admin/noticias/${encodeURIComponent(post.id)}/relacionadas`}>Relacionar</Link>
                <button className={styles.textButton} type="button" onClick={() => void toggleHidden(post)}>{post.hidden ? "Mostrar" : "Ocultar"}</button>
                <button className={styles.textButton} type="button" onClick={() => void trash(post)}>Excluir</button>
              </div>
            </article>
          ))}
          {!fetching && filteredPosts.length === 0 && (
            <p className={styles.emptyState}>Nenhuma notícia encontrada com os filtros atuais.</p>
          )}
        </div>
        )}
      </section>
    </div>
  );
}
