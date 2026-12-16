"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import styles from "../noticias.module.css";
import { API_URL, fetchPosts, type AdminPost } from "../adminPosts";

const RETENTION_DAYS = 7;

function daysLeft(deletedAtMs: number): number {
  const elapsedMs = Date.now() - deletedAtMs;
  const remainingMs = RETENTION_DAYS * 24 * 60 * 60 * 1000 - elapsedMs;
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

/**
 * Lixeira de notícias: mostra os posts excluídos (postMeta.deletedAtMs),
 * quantos dias faltam até a exclusão definitiva (job diário à meia-noite,
 * ver apps/api/scripts/cleanup_trashed_posts.ts) e permite restaurar.
 * Pedido do Alexandre em 12/12/2026.
 */
export default function LixeiraPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [fetching, setFetching] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    void (async () => {
      try {
        setPosts(await fetchPosts(await user.getIdToken()));
      } catch {
        setFeedback("Não foi possível carregar a lixeira.");
      } finally {
        setFetching(false);
      }
    })();
  }, [user, isAdmin]);

  async function restore(post: AdminPost) {
    if (!user) return;
    try {
      const response = await fetch(`${API_URL}/api/admin/posts/${post.id}/restore`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${await user.getIdToken()}` },
      });
      if (!response.ok) {
        setFeedback("Erro ao restaurar a notícia.");
        return;
      }
      setPosts((current) => current.filter((item) => item.id !== post.id));
    } catch {
      setFeedback("Erro ao restaurar a notícia.");
    }
  }

  if (loading || !user || isAdmin !== true) return <AdminPageSkeleton />;

  const trashed = posts.filter((p) => p.deletedAtMs);

  return (
    <div className={styles.wrapper}>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Administração de conteúdo</p>
          <h1 className={styles.title}>Lixeira de notícias</h1>
          <p className={styles.hint}>
            Notícias excluídas ficam aqui por {RETENTION_DAYS} dias antes de serem apagadas
            definitivamente (job diário à meia-noite). Restaure a qualquer momento antes disso.
          </p>
        </div>
        <Link className={styles.secondaryButton} href="/admin/noticias">Voltar para a lista</Link>
      </div>

      {feedback && <p className={styles.error} role="alert">{feedback}</p>}

      <section className={styles.card} aria-label="Notícias na lixeira">
        <div className={styles.cardHeader}>
          <h2 className={styles.sectionTitle}>Na lixeira</h2>
          {!fetching && <span className={styles.counter}>{trashed.length} item(ns)</span>}
        </div>

        {fetching ? (
          <AdminPageSkeleton showHeading={false} rows={4} />
        ) : (
        <div className={styles.postList}>
          {trashed.map((post) => (
            <article key={post.id} className={styles.postRow}>
              <div className={styles.postThumb}>
                {post.image ? <img src={post.image} alt={`Foto de capa da notícia "${post.title}" (na lixeira)`} /> : <span>sem foto</span>}
              </div>
              <div className={styles.postInfo}>
                <h3>{post.title}</h3>
                <p>
                  {post.dateText} · excluída há {Math.floor((Date.now() - (post.deletedAtMs ?? 0)) / (24 * 60 * 60 * 1000))} dia(s)
                  {" "}· apaga definitivamente em {daysLeft(post.deletedAtMs ?? Date.now())} dia(s)
                </p>
              </div>
              <div className={styles.rowActions}>
                <button className={styles.textButton} type="button" onClick={() => void restore(post)}>Restaurar</button>
              </div>
            </article>
          ))}
          {!fetching && trashed.length === 0 && (
            <p className={styles.emptyState}>A lixeira está vazia.</p>
          )}
        </div>
        )}
      </section>
    </div>
  );
}
