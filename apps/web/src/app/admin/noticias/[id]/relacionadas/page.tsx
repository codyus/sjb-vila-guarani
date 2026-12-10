"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAdminAuth } from "../../../AdminAuthContext";
import { API_URL, fetchPosts, type AdminPost } from "../../adminPosts";
import styles from "../../noticias.module.css";

export default function RelacionarNoticiasPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = decodeURIComponent(params.id);

  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    void (async () => {
      try {
        const data = await fetchPosts(await user.getIdToken());
        setPosts(data);
        const current = data.find((item) => item.id === id);
        if (!current) throw new Error("Notícia não encontrada");
        setSelected(current.relatedIds);
      } catch {
        setFeedback("Não foi possível carregar os relacionamentos.");
      }
    })();
  }, [user, isAdmin, id]);

  async function save() {
    if (!user) return;
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(`${API_URL}/api/admin/posts/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({ relatedIds: selected }),
      });
      setFeedback(response.ok ? "Relacionamentos salvos." : "Erro ao salvar os relacionamentos.");
    } catch {
      setFeedback("Erro de conexão ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  const current = posts.find((item) => item.id === id);

  const candidates = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
    return posts
      .filter((post) => post.id !== id)
      .filter((post) => !normalizedQuery || post.title.toLocaleLowerCase("pt-BR").includes(normalizedQuery))
      .filter((post) => !fromDate || (post.dateISO !== null && post.dateISO >= fromDate))
      .filter((post) => !toDate || (post.dateISO !== null && post.dateISO <= `${toDate}T23:59:59.999Z`))
      .sort((a, b) => (b.dateISO ?? "").localeCompare(a.dateISO ?? ""));
  }, [fromDate, id, posts, query, toDate]);

  function toggleSelection(postId: string) {
    setSelected((items) =>
      items.includes(postId) ? items.filter((item) => item !== postId) : [...items, postId]
    );
  }

  if (loading || !user || isAdmin !== true) {
    return <div className={styles.wrapper}>Carregando…</div>;
  }

  return (
    <div className={styles.wrapper}>
      <div className={styles.pageHeader}>
        <div>
          <p className={styles.eyebrow}>Fluxo 3 de 3</p>
          <h1 className={styles.title}>Relacionar notícias</h1>
          <p className={styles.hint}>
            {current ? `Escolha as notícias relacionadas a “${current.title}”.` : "Carregando notícia…"}
          </p>
        </div>
        <Link className={styles.secondaryButton} href="/admin/noticias">Voltar à lista</Link>
      </div>

      {current && (
        <nav className={styles.flowNav} aria-label="Fluxos de notícias">
          <Link href="/admin/noticias">1. Lista de notícias</Link>
          <Link href={`/admin/noticias/${encodeURIComponent(current.id)}`}>2. Editar notícia</Link>
          <span className={styles.flowNavActive}>3. Relacionar notícias</span>
        </nav>
      )}

      {feedback && !current && <p className={styles.error}>{feedback}</p>}

      {current && (
        <section className={styles.card}>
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

          <p className={styles.filterSummary}>
            {candidates.length} notícia(s) encontrada(s). Selecionadas: {selected.length}.
          </p>

          <div className={styles.checkboxList}>
            {candidates.map((post) => (
              <label key={post.id} className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={selected.includes(post.id)}
                  onChange={() => toggleSelection(post.id)}
                />
                <span>
                  <strong>{post.title}</strong>
                  <small>{post.dateText || "Data não informada"}</small>
                </span>
              </label>
            ))}
          </div>

          {candidates.length === 0 && (
            <p className={styles.emptyState}>Nenhuma notícia corresponde aos filtros.</p>
          )}

          <div className={styles.saveRow}>
            <button
              className={styles.primaryButton}
              type="button"
              onClick={() => void save()}
              disabled={saving}
            >
              {saving ? "Salvando…" : "Salvar relacionamentos"}
            </button>
            {feedback && <p className={styles.feedback}>{feedback}</p>}
          </div>
        </section>
      )}
    </div>
  );
}
