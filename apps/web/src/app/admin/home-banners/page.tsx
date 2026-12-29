"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./home-banners.module.css";

type Banner = { id: string; image: string; order: number; hidden: boolean; updatedAt?: string; updatedBy?: string };
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export default function AdminHomeBannersPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [banners, setBanners] = useState<Banner[]>([]);
  const [fetching, setFetching] = useState(true);
  const [image, setImage] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { others } = useEditingPresence("home-banner", selectedId);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<Banner>();

  useEffect(() => {
    if (!loading && (!user || isAdmin !== true)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  async function load() {
    if (!user) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-banners`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) setBanners(await response.json());
    setFetching(false);
  }

  useEffect(() => {
    if (user && isAdmin === true) void load();
  }, [user, isAdmin]);

  async function update(id: string, patch: Partial<Banner>) {
    if (!user) return;
    const token = await user.getIdToken();
    const current = banners.find((banner) => banner.id === id);
    const response = await runConflictAwareRequest(() =>
      fetch(`${API_URL}/api/admin/home-banners/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...patch, expectedUpdatedAt: current?.updatedAt }),
      })
    );
    if (!response) return;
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

  async function reorderBanners(sourceId: string, targetId: string) {
    if (sourceId === targetId || !user) return;
    const sourceIndex = banners.findIndex((banner) => banner.id === sourceId);
    const targetIndex = banners.findIndex((banner) => banner.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const reordered = [...banners];
    const [moved] = reordered.splice(sourceIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    const normalized = reordered.map((banner, index) => ({ ...banner, order: index }));
    setBanners(normalized);
    setFeedback("Salvando nova ordem…");

    try {
      const token = await user.getIdToken();
      const responses = await Promise.all(
        normalized.map((banner) =>
          fetch(`${API_URL}/api/admin/home-banners/${banner.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ order: banner.order }),
          })
        )
      );
      if (responses.every((response) => response.ok)) {
        setFeedback("Ordem dos banners atualizada.");
      } else {
        setFeedback("Não foi possível salvar a nova ordem.");
        await load();
      }
    } catch {
      setFeedback("Não foi possível salvar a nova ordem.");
      await load();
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

  if (loading || !user || isAdmin !== true) return <AdminPageSkeleton />;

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
      <EditingPresenceBanner others={others} />
      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={3} />
      ) : (
      <div className={styles.list}>
        {banners.map((banner, index) => {
          const isSelected = selectedId === banner.id;
          const isDraggedOver = dragOverId === banner.id && draggedId !== banner.id;
          return (
            <article
              className={`${styles.card} ${banner.hidden ? styles.cardHidden : ""} ${isDraggedOver ? styles.cardDragOver : ""}`}
              key={banner.id}
              draggable
              onDragStart={(event) => {
                setDraggedId(banner.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", banner.id);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDragOverId(banner.id);
              }}
              onDragLeave={() => setDragOverId(null)}
              onDrop={(event) => {
                event.preventDefault();
                const sourceId = event.dataTransfer.getData("text/plain") || draggedId;
                if (sourceId) void reorderBanners(sourceId, banner.id);
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              onClick={() => setSelectedId(isSelected ? null : banner.id)}
            >
              <div className={styles.previewFrame}>
                <img className={styles.preview} src={banner.image} alt={`Prévia do banner ${index + 1}`} />
                {banner.hidden && <span className={styles.hiddenBadge}>Oculto</span>}
                <span className={styles.positionBadge}>{index + 1}</span>
              </div>
              <div className={styles.cardBody}>
                <div className={styles.cardSummary}>
                  <strong>Banner {index + 1}</strong>
                  <span>{banner.hidden ? "Não aparece na home" : "Visível na home"}</span>
                </div>
                <span className={styles.dragHint}>Arraste para reposicionar</span>
                {isSelected && (
                  <div className={styles.controls} onClick={(event) => event.stopPropagation()}>
                    <button className={styles.button} type="button" onClick={() => void update(banner.id, { hidden: !banner.hidden })}>
                      {banner.hidden ? "Mostrar banner" : "Ocultar banner"}
                    </button>
                    {isSuperAdmin && <button className={styles.deleteButton} type="button" onClick={() => void removeBanner(banner.id)}>
                      Excluir banner
                    </button>}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      )}
      {conflict && (
        <ConflictModal
          updatedBy={conflict.latest.updatedBy}
          updatedAt={conflict.latest.updatedAt}
          onReload={async () => {
            dismissConflict();
            await load();
          }}
          onCancel={dismissConflict}
        />
      )}
    </main>
  );
}
