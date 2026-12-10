"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import styles from "./noticias.module.css";

import { API_URL, fetchPosts, type AdminPost } from "./adminPosts";

export default function AdminNoticiasPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [fetching, setFetching] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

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

  const filteredPosts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
    return posts
      .filter((post) => !normalizedQuery || post.title.toLocaleLowerCase("pt-BR").includes(normalizedQuery))
      .filter((post) => !fromDate || (post.dateISO !== null && post.dateISO >= fromDate))
      .filter((post) => !toDate || (post.dateISO !== null && post.dateISO <= `${toDate}T23:59:59.999Z`));
  }, [posts, query, fromDate, toDate]);

  async function toggleHidden(post: AdminPost) {
    if (!user) return;
    const hidden = !post.hidden;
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
  }

  if (loading || !user || isAdmin !== true) return <div className={styles.wrapper}>Carregando…</div>;

  return (
    <div className={styles.wrapper}>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Administração de conteúdo</p>
          <h1 className={styles.title}>Notícias</h1>
          <p className={styles.hint}>A lista, o editor e os relacionamentos agora ficam em janelas separadas.</p>
        </div>
        <Link className={styles.primaryButton} href="/admin/noticias/nova">+ Nova notícia</Link>
      </div>

      <nav className={styles.flowNav} aria-label="Fluxos de notícias">
        <span className={styles.flowNavActive}>1. Lista de notícias</span>
        <Link href="/admin/noticias/nova">2. Adicionar/editar</Link>
        <span>3. Relacionar (a partir da seleção)</span>
      </nav>

      {feedback && <p className={styles.error}>{feedback}</p>}

      <section className={styles.card} aria-label="Filtros e lista de notícias">
        <div className={styles.filterGrid}>
          <label className={styles.fieldLabel}>
            Buscar por título
            <input
              className={styles.textInput}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Digite parte do nome da notícia"
            />
          </label>
          <label className={styles.fieldLabel}>
            Publicada a partir de
            <input
              className={styles.textInput}
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label className={styles.fieldLabel}>
            Publicada até
            <input
              className={styles.textInput}
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
            />
          </label>
        </div>

        <div className={styles.cardHeader}>
          <h2 className={styles.sectionTitle}>
            {fetching ? "Carregando notícias…" : "Todas as notícias"}
          </h2>
          {!fetching && (
            <span className={styles.counter}>
              {filteredPosts.length} de {posts.length} item(ns)
            </span>
          )}
        </div>

        <div className={styles.postList}>
          {filteredPosts.map((post) => (
            <article key={post.id} className={styles.postRow}>
              <div className={styles.postThumb}>
                {post.image ? <img src={post.image} alt="" /> : <span>sem foto</span>}
              </div>
              <div className={styles.postInfo}>
                <h3>{post.title}</h3>
                <p>{post.dateText} · {post.relatedIds.length} relacionada(s){post.hidden ? " · oculto" : ""}</p>
              </div>
              <div className={styles.rowActions}>
                <Link className={styles.secondaryButton} href={`/admin/noticias/${encodeURIComponent(post.id)}`}>Editar</Link>
                <Link className={styles.secondaryButton} href={`/admin/noticias/${encodeURIComponent(post.id)}/relacionadas`}>Relacionar</Link>
                <button className={styles.textButton} type="button" onClick={() => void toggleHidden(post)}>{post.hidden ? "Mostrar" : "Ocultar"}</button>
              </div>
            </article>
          ))}
          {!fetching && filteredPosts.length === 0 && (
            <p className={styles.emptyState}>Nenhuma notícia encontrada com os filtros atuais.</p>
          )}
        </div>
      </section>
    </div>
  );
}
