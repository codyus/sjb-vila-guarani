"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import RichTextEditor from "./RichTextEditor";
import styles from "./noticias.module.css";

interface AdminPost {
  id: string;
  slug: string;
  title: string;
  dateText: string;
  relatedIds: string[];
  contentHtml: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export default function AdminNoticiasPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();

  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [fetching, setFetching] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftRelated, setDraftRelated] = useState<string[]>([]);
  const [draftContent, setDraftContent] = useState("");
  const [authToken, setAuthToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    (async () => {
      setFetching(true);
      const token = await user.getIdToken();
      setAuthToken(token);
      const res = await fetch(`${API_URL}/api/admin/posts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as AdminPost[];
      setPosts(data);
      setFetching(false);
    })();
  }, [user, isAdmin]);

  const selectedPost = useMemo(() => posts.find((p) => p.id === selectedId) ?? null, [posts, selectedId]);

  function openEditor(post: AdminPost) {
    setSelectedId(post.id);
    setDraftRelated(post.relatedIds);
    setDraftContent(post.contentHtml);
    setFeedback(null);
  }

  function toggleRelated(id: string) {
    setDraftRelated((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  async function save() {
    if (!user || !selectedPost) return;
    setSaving(true);
    setFeedback(null);
    const token = await user.getIdToken();
    const relatedResponse = await fetch(`${API_URL}/api/admin/posts/${selectedPost.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ relatedIds: draftRelated }),
    });
    const contentResponse = await fetch(`${API_URL}/api/admin/posts/${selectedPost.id}/content`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ contentHtml: draftContent }),
    });
    setSaving(false);
    if (relatedResponse.ok && contentResponse.ok) {
      setPosts((current) =>
        current.map((p) =>
          p.id === selectedPost.id ? { ...p, relatedIds: draftRelated, contentHtml: draftContent } : p
        )
      );
      setFeedback("Salvo.");
    } else {
      setFeedback("Erro ao salvar. Tente novamente.");
    }
  }

  if (loading || !user || isAdmin !== true) {
    return <div className={styles.wrapper}>Carregando…</div>;
  }

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>Notícias — conteúdo e relacionadas</h1>
      <p className={styles.hint}>
        Selecione uma notícia na lista, edite o texto formatado e as imagens no painel central e escolha as relacionadas no painel à direita.
      </p>

      {fetching ? (
        <p>Carregando notícias…</p>
      ) : (
        <div className={styles.layout}>
          <label className={styles.mobilePostPicker}>
            <span>Notícia para editar</span>
            <select
              value={selectedId ?? ""}
              onChange={(event) => {
                const post = posts.find((item) => item.id === event.target.value);
                if (post) openEditor(post);
              }}
            >
              <option value="" disabled>
                Selecione uma notícia
              </option>
              {posts.map((post) => (
                <option key={post.id} value={post.id}>
                  {post.title}
                </option>
              ))}
            </select>
          </label>

          <section className={styles.listPanel} aria-label="Lista de notícias">
            <h2 className={styles.panelTitle}>Notícias</h2>
            <ul className={styles.list}>
              {posts.map((post) => (
                <li key={post.id}>
                  <button
                    type="button"
                    className={`${styles.listItem} ${selectedId === post.id ? styles.listItemActive : ""}`}
                    onClick={() => openEditor(post)}
                  >
                    <span className={styles.listItemTitle}>{post.title}</span>
                    <span className={styles.listItemMeta}>
                      {post.dateText} · {post.relatedIds.length} relacionada(s)
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.editorPanel} aria-label="Edição de conteúdo">
            {selectedPost ? (
              <>
                <h2 className={styles.editorTitle}>{selectedPost.title}</h2>
                <RichTextEditor value={draftContent} token={authToken} onChange={setDraftContent} />
                <div className={styles.saveRow}>
                  <button type="button" className={styles.saveButton} onClick={save} disabled={saving}>
                    {saving ? "Salvando…" : "Salvar"}
                  </button>
                  {feedback && <p className={styles.feedback}>{feedback}</p>}
                </div>
              </>
            ) : (
              <p className={styles.emptyState}>Selecione uma notícia na lista para editar o conteúdo.</p>
            )}
          </section>

          <section className={styles.relatedPanel} aria-label="Notícias relacionadas">
            <h3 className={styles.panelTitle}>Notícias relacionadas</h3>
            {selectedPost ? (
              <div className={styles.checkboxList}>
                {posts
                  .filter((p) => p.id !== selectedPost.id)
                  .map((p) => (
                    <label key={p.id} className={styles.checkboxRow}>
                      <input
                        type="checkbox"
                        checked={draftRelated.includes(p.id)}
                        onChange={() => toggleRelated(p.id)}
                      />
                      {p.title}
                    </label>
                  ))}
              </div>
            ) : (
              <p className={styles.emptyState}>Selecione uma notícia para editar as relacionadas.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
