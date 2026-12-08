"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import styles from "./noticias.module.css";

interface AdminPost {
  id: string;
  slug: string;
  title: string;
  dateText: string;
  relatedIds: string[];
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export default function AdminNoticiasPage() {
  const { user, loading, isSuperAdmin } = useAdminAuth();
  const router = useRouter();

  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [fetching, setFetching] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftRelated, setDraftRelated] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isSuperAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isSuperAdmin, router]);

  useEffect(() => {
    if (!user || isSuperAdmin !== true) return;
    (async () => {
      setFetching(true);
      const token = await user.getIdToken();
      const res = await fetch(`${API_URL}/api/admin/posts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as AdminPost[];
      setPosts(data);
      setFetching(false);
    })();
  }, [user, isSuperAdmin]);

  const selectedPost = useMemo(() => posts.find((p) => p.id === selectedId) ?? null, [posts, selectedId]);

  function openEditor(post: AdminPost) {
    setSelectedId(post.id);
    setDraftRelated(post.relatedIds);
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
    const res = await fetch(`${API_URL}/api/admin/posts/${selectedPost.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ relatedIds: draftRelated }),
    });
    setSaving(false);
    if (res.ok) {
      setPosts((current) =>
        current.map((p) => (p.id === selectedPost.id ? { ...p, relatedIds: draftRelated } : p))
      );
      setFeedback("Salvo.");
    } else {
      setFeedback("Erro ao salvar. Tente novamente.");
    }
  }

  if (loading || !user || isSuperAdmin !== true) {
    return <div className={styles.wrapper}>Carregando…</div>;
  }

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>Notícias — relacionadas</h1>
      <p className={styles.hint}>
        Escolha, para cada notícia, quais outras notícias devem aparecer como
        &quot;relacionadas&quot;. Sem nenhuma escolhida, o site mostra 2 notícias
        aleatórias como indicação.
      </p>

      {fetching ? (
        <p>Carregando notícias…</p>
      ) : (
        <div className={styles.layout}>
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

          <div className={styles.editor}>
            {selectedPost ? (
              <>
                <h2 className={styles.editorTitle}>{selectedPost.title}</h2>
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
                <button type="button" className={styles.saveButton} onClick={save} disabled={saving}>
                  {saving ? "Salvando…" : "Salvar"}
                </button>
                {feedback && <p className={styles.feedback}>{feedback}</p>}
              </>
            ) : (
              <p>Selecione uma notícia na lista para editar as relacionadas.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
