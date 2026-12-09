"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import RichTextEditor from "./RichTextEditor";
import styles from "./noticias.module.css";

interface AdminPost {
  id: string;
  slug: string;
  title: string;
  dateText: string;
  image: string | null;
  relatedIds: string[];
  contentHtml: string;
  hidden: boolean;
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

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newImage, setNewImage] = useState<string | null>(null);
  const [uploadingNewImage, setUploadingNewImage] = useState(false);
  const [creatingSaving, setCreatingSaving] = useState(false);
  const [createFeedback, setCreateFeedback] = useState<string | null>(null);
  const newImageInputRef = useRef<HTMLInputElement>(null);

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
    setCreating(false);
  }

  function toggleRelated(id: string) {
    setDraftRelated((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  async function toggleHidden(post: AdminPost) {
    if (!user) return;
    const hidden = !post.hidden;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/posts/${post.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ hidden }),
    });
    if (response.ok) {
      setPosts((current) => current.map((item) => (item.id === post.id ? { ...item, hidden } : item)));
      if (selectedId === post.id) setFeedback(hidden ? "Notícia ocultada." : "Notícia visível.");
    } else if (selectedId === post.id) {
      setFeedback("Erro ao alterar visibilidade. Tente novamente.");
    }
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

  function openCreateForm() {
    setCreating(true);
    setSelectedId(null);
    setNewTitle("");
    setNewImage(null);
    setCreateFeedback(null);
  }

  async function uploadNewImage(file: File) {
    if (!user) return;
    setUploadingNewImage(true);
    setCreateFeedback(null);
    const token = await user.getIdToken();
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
      const result = (await response.json()) as { url?: string };
      if (!result.url) throw new Error("URL ausente na resposta");
      setNewImage(result.url);
    } catch {
      setCreateFeedback("Erro ao enviar a imagem. Tente novamente.");
    } finally {
      setUploadingNewImage(false);
    }
  }

  async function createPost() {
    if (!user || !newTitle.trim()) {
      setCreateFeedback("Informe um título para a notícia.");
      return;
    }
    setCreatingSaving(true);
    setCreateFeedback(null);
    const token = await user.getIdToken();
    try {
      const response = await fetch(`${API_URL}/api/admin/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title: newTitle.trim(), image: newImage }),
      });
      if (!response.ok) throw new Error("Falha ao criar notícia");
      const created = (await response.json()) as AdminPost;
      setPosts((current) => [created, ...current]);
      setCreating(false);
      openEditor(created);
    } catch {
      setCreateFeedback("Erro ao criar a notícia. Tente novamente.");
    } finally {
      setCreatingSaving(false);
    }
  }

  if (loading || !user || isAdmin !== true) {
    return <div className={styles.wrapper}>Carregando…</div>;
  }

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>Notícias — conteúdo e relacionadas</h1>
      <p className={styles.hint}>
        Selecione uma notícia na lista, edite o texto formatado e as imagens no painel central e escolha as relacionadas no painel à direita. Use &quot;Nova notícia&quot; para publicar um post novo.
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
            <div className={styles.listPanelHeader}>
              <h2 className={styles.panelTitle}>Notícias</h2>
              <button type="button" className={styles.newButton} onClick={openCreateForm}>
                + Nova notícia
              </button>
            </div>
            <ul className={styles.list}>
              {posts.map((post) => (
                <li key={post.id}>
                  <div className={styles.listItemRow}>
                    <button
                      type="button"
                      className={`${styles.listItem} ${selectedId === post.id ? styles.listItemActive : ""}`}
                      onClick={() => openEditor(post)}
                    >
                      <span className={styles.listItemThumb}>
                        {post.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={post.image} alt="" />
                        ) : (
                          <span className={styles.listItemThumbPlaceholder} aria-hidden="true">
                            sem foto
                          </span>
                        )}
                      </span>
                      <span className={styles.listItemInfo}>
                        <span className={styles.listItemTitle}>{post.title}</span>
                        <span className={styles.listItemMeta}>
                          {post.dateText} · {post.relatedIds.length} relacionada(s)
                          {post.hidden ? " · oculto" : ""}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.hideToggle}
                      onClick={() => toggleHidden(post)}
                      aria-pressed={post.hidden}
                      aria-label={`${post.hidden ? "Mostrar" : "Ocultar"} ${post.title}`}
                    >
                      {post.hidden ? "Mostrar" : "Ocultar"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.editorPanel} aria-label="Edição de conteúdo">
            {creating ? (
              <>
                <h2 className={styles.editorTitle}>Nova notícia</h2>
                <label className={styles.newFieldLabel}>
                  Título
                  <input
                    type="text"
                    className={styles.newTitleInput}
                    value={newTitle}
                    onChange={(event) => setNewTitle(event.target.value)}
                    placeholder="Título da notícia"
                  />
                </label>
                <label className={styles.newFieldLabel}>
                  Foto de capa (opcional)
                  <input
                    ref={newImageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) uploadNewImage(file);
                    }}
                  />
                </label>
                {uploadingNewImage && <p className={styles.hint}>Enviando imagem…</p>}
                {newImage && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={newImage} alt="Prévia da capa" className={styles.newImagePreview} />
                )}
                <div className={styles.saveRow}>
                  <button type="button" className={styles.saveButton} onClick={createPost} disabled={creatingSaving}>
                    {creatingSaving ? "Criando…" : "Criar notícia"}
                  </button>
                  <button
                    type="button"
                    className={styles.cancelButton}
                    onClick={() => setCreating(false)}
                    disabled={creatingSaving}
                  >
                    Cancelar
                  </button>
                  {createFeedback && <p className={styles.feedback}>{createFeedback}</p>}
                </div>
                <p className={styles.hint}>
                  Depois de criar, edite o conteúdo completo e as notícias relacionadas normalmente, como em qualquer outra notícia.
                </p>
              </>
            ) : selectedPost ? (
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
              <p className={styles.emptyState}>
                {creating
                  ? "Crie a notícia primeiro para poder escolher relacionadas."
                  : "Selecione uma notícia para editar as relacionadas."}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
