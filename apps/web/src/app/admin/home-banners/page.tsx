"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import styles from "./home-banners.module.css";

type Banner = { id: string; image: string; order: number; hidden: boolean };
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export default function AdminHomeBannersPage() {
  const { user, loading, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [image, setImage] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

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

  async function removeBanner(id: string) {
    if (!user) return;
    if (!window.confirm("Excluir este banner definitivamente? Esta ação não pode ser desfeita.")) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-banners/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) {
      setFeedback("Banner excluído.");
      await load();
    } else {
      setFeedback("Não foi possível excluir o banner.");
    }
  }

  async function uploadBanner(file: File) {
    if (!user) return;
    setUploading(true);
    setFeedback(null);
    const token = await user.getIdToken();
    const form = new FormData();
    form.append("file", file);
    form.append("entityPrefix", "home-banners");
    try {
      const response = await fetch(`${API_URL}/api/admin/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!response.ok) throw new Error("Falha no upload");
      const result = (await response.json()) as { url?: string };
      if (!result.url) throw new Error("URL ausente na resposta");
      setImage(result.url);
      setFeedback("Imagem enviada. Confirme em Adicionar banner.");
    } catch {
      setFeedback("Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (file) void uploadBanner(file);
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
        <div
          className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            handleFiles(event.dataTransfer.files);
          }}
          onClick={() => fileRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") fileRef.current?.click();
          }}
        >
          <strong>{uploading ? "Enviando imagem…" : "Arraste o banner aqui"}</strong>
          <span>ou toque para selecionar um arquivo</span>
          <input
            ref={fileRef}
            className={styles.fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => handleFiles(event.target.files)}
          />
        </div>
        <div className={styles.urlRow}>
          <input className={styles.input} value={image} onChange={(event) => setImage(event.target.value)} placeholder="URL ou caminho do banner" />
          <button className={styles.button} type="button" onClick={add} disabled={uploading || !image.trim()}>Adicionar banner</button>
        </div>
      </div>
      {feedback && <p>{feedback}</p>}
      <div className={styles.list}>
        {banners.map((banner) => (
          <article className={styles.card} key={banner.id}>
            <img className={styles.preview} src={banner.image} alt="Prévia do banner" />
            <div className={styles.controls}>
              <label>Ordem <input className={styles.smallInput} type="number" value={banner.order} onChange={(event) => void update(banner.id, { order: Number(event.target.value) })} /></label>
              <button className={styles.button} type="button" onClick={() => void update(banner.id, { hidden: !banner.hidden })}>{banner.hidden ? "Mostrar" : "Ocultar"}</button>
              <button className={styles.deleteButton} type="button" onClick={() => void removeBanner(banner.id)}>Excluir</button>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
