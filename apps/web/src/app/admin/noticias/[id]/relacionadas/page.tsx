"use client";

import { useEffect, useState } from "react";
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

  useEffect(() => { if (!loading && (!user || isAdmin === false)) router.replace("/admin/login"); }, [loading, user, isAdmin, router]);
  useEffect(() => {
    if (!user || isAdmin !== true) return;
    void (async () => { try { const data = await fetchPosts(await user.getIdToken()); setPosts(data); const current = data.find((item) => item.id === id); if (!current) throw new Error(); setSelected(current.relatedIds); } catch { setFeedback("Não foi possível carregar os relacionamentos."); } })();
  }, [user, isAdmin, id]);

  async function save() {
    if (!user) return;
    setSaving(true); setFeedback(null);
    const response = await fetch(`${API_URL}/api/admin/posts/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` }, body: JSON.stringify({ relatedIds: selected }) });
    setSaving(false); setFeedback(response.ok ? "Relacionamentos salvos." : "Erro ao salvar os relacionamentos.");
  }

  const current = posts.find((item) => item.id === id);
  if (loading || !user || isAdmin !== true) return <div className={styles.wrapper}>Carregando…</div>;
  return <div className={styles.wrapper}>
    <div className={styles.pageHeader}><div><p className={styles.eyebrow}>Fluxo 3 de 3</p><h1 className={styles.title}>Relacionar notícias</h1><p className={styles.hint}>{current ? `Escolha as notícias relacionadas a “${current.title}”.` : "Carregando notícia…"}</p></div><Link className={styles.secondaryButton} href="/admin/noticias">Voltar à lista</Link></div>
    {current && <nav className={styles.flowNav} aria-label="Fluxos de notícias"><Link href="/admin/noticias">1. Lista de notícias</Link><Link href={`/admin/noticias/${encodeURIComponent(current.id)}`}>2. Editar notícia</Link><span className={styles.flowNavActive}>3. Relacionar notícias</span></nav>}
    {feedback && !current && <p className={styles.error}>{feedback}</p>}
    {current && <section className={styles.card}><div className={styles.checkboxList}>{posts.filter((post) => post.id !== current.id).map((post) => <label key={post.id} className={styles.checkboxRow}><input type="checkbox" checked={selected.includes(post.id)} onChange={() => setSelected((items) => items.includes(post.id) ? items.filter((item) => item !== post.id) : [...items, post.id])} />{post.title}</label>)}</div><div className={styles.saveRow}><button className={styles.primaryButton} type="button" onClick={() => void save()} disabled={saving}>{saving ? "Salvando…" : "Salvar relacionamentos"}</button>{feedback && <p className={styles.feedback}>{feedback}</p>}</div></section>}
  </div>;
}
