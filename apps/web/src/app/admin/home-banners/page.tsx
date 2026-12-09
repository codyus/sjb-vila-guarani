"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import styles from "./home-banners.module.css";

type Banner = { id: string; image: string; order: number; hidden: boolean; fallback?: boolean };
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export default function AdminHomeBannersPage() {
  const { user, loading, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [image, setImage] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && (!user || isSuperAdmin !== true)) router.replace("/admin/login");
  }, [loading, user, isSuperAdmin, router]);

  async function load() {
    if (!user) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-banners`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) setBanners(await response.json());
  }

  useEffect(() => {
    if (user && isSuperAdmin === true) void load();
  }, [user, isSuperAdmin]);

  async function update(id: string, patch: Partial<Banner>) {
    if (!user) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-banners/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (response.ok) await load();
    else setFeedback("Não foi possível salvar o banner.");
  }

  async function add() {
    if (!user || !image.trim()) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-banners`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ image: image.trim() }),
    });
    if (response.ok) {
      setImage("");
      setFeedback("Banner adicionado.");
      await load();
    }
  }

  if (loading || !user || isSuperAdmin !== true) return <div className={styles.wrapper}>Carregando…</div>;

  return (
    <main className={styles.wrapper}>
      <h1 className={styles.title}>Banners da home</h1>
      <p className={styles.hint}>Banners legados exibidos depois do hero novo e antes da galeria de fotos.</p>
      <div className={styles.addRow}>
        <input className={styles.input} value={image} onChange={(event) => setImage(event.target.value)} placeholder="URL ou caminho do banner" />
        <button className={styles.button} type="button" onClick={add}>Adicionar</button>
      </div>
      {feedback && <p>{feedback}</p>}
      <div className={styles.list}>
        {banners.map((banner) => (
          <article className={styles.card} key={banner.id}>
            <img className={styles.preview} src={banner.image} alt="Prévia do banner" />
            <div className={styles.controls}>
              <label>Ordem <input className={styles.smallInput} type="number" value={banner.order} onChange={(event) => void update(banner.id, { order: Number(event.target.value) })} /></label>
              {!banner.fallback && <button className={styles.button} type="button" onClick={() => void update(banner.id, { hidden: !banner.hidden })}>{banner.hidden ? "Mostrar" : "Ocultar"}</button>}
              {banner.fallback && <span className={styles.fallback}>Legado — crie um override para editar</span>}
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
