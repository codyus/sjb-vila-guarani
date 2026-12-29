"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./home-carousels.module.css";

type CarouselImage = { url: string; order: number; hidden: boolean };
type Carousel = { id: string; title: string; subtitle: string; images: CarouselImage[]; order: number; hidden: boolean; updatedAt?: string; updatedBy?: string };
type CarouselDraft = Pick<Carousel, "title" | "subtitle">;
type SaveState = { kind: "success" | "error"; message: string };
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export default function AdminHomeCarouselsPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();
  const [carousels, setCarousels] = useState<Carousel[]>([]);
  const [fetching, setFetching] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, CarouselDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveStates, setSaveStates] = useState<Record<string, SaveState | undefined>>({});
  const [newTitle, setNewTitle] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("");
  const [newImages, setNewImages] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { others } = useEditingPresence("home-carousel", activeId);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<Carousel>();

  useEffect(() => {
    if (!loading && (!user || isAdmin !== true)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  async function load() {
    if (!user) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-carousels`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) {
      const nextCarousels = (await response.json()) as Carousel[];
      setCarousels(nextCarousels);
      setDrafts((current) => {
        const next = { ...current };
        for (const carousel of nextCarousels) {
          if (!next[carousel.id]) next[carousel.id] = { title: carousel.title, subtitle: carousel.subtitle };
        }
        return next;
      });
    }
    setFetching(false);
  }

  useEffect(() => {
    if (user && isAdmin === true) void load();
  }, [user, isAdmin]);

  function updateDraft(id: string, field: keyof CarouselDraft, value: string) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], [field]: value } }));
    setSaveStates((current) => ({ ...current, [id]: undefined }));
  }

  async function saveMetadata(id: string) {
    if (!user) return;
    const carousel = carousels.find((item) => item.id === id);
    const draft = drafts[id];
    if (!carousel || !draft || (draft.title === carousel.title && draft.subtitle === carousel.subtitle) || savingId) return;
    setSavingId(id);
    setSaveStates((current) => ({ ...current, [id]: undefined }));
    try {
      const token = await user.getIdToken();
      const response = await runConflictAwareRequest(() =>
        fetch(`${API_URL}/api/admin/home-carousels/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ title: draft.title, subtitle: draft.subtitle, expectedUpdatedAt: carousel.updatedAt }),
        })
      );
      if (!response) return;
      if (response.ok) {
        const updated = (await response.json()) as Carousel;
        setCarousels((current) => current.map((item) => item.id === id ? updated : item));
        setDrafts((current) => ({ ...current, [id]: { title: updated.title, subtitle: updated.subtitle } }));
        setSaveStates((current) => ({ ...current, [id]: { kind: "success", message: "Alterações salvas." } }));
      } else {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setSaveStates((current) => ({ ...current, [id]: { kind: "error", message: data?.error || "Não foi possível salvar. Tente novamente." } }));
      }
    } catch {
      setSaveStates((current) => ({ ...current, [id]: { kind: "error", message: "Não foi possível salvar. Tente novamente." } }));
    } finally {
      setSavingId(null);
    }
  }

  async function update(id: string, patch: Partial<Carousel>) {
    if (!user) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-carousels/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (response.ok) {
      const updated = (await response.json()) as Carousel;
      setCarousels((current) => current.map((item) => item.id === id ? updated : item));
      setDrafts((current) => ({ ...current, [id]: { title: updated.title, subtitle: updated.subtitle } }));
      setFeedback("Carrossel atualizado.");
    } else {
      const data = await response.json();
      setFeedback(data.error || "Não foi possível salvar o carrossel.");
    }
  }

  async function removeCarousel(id: string) {
    if (!user || !isSuperAdmin) return;
    if (!window.confirm("Excluir este carrossel definitivamente? Esta ação não pode ser desfeita.")) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-carousels/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) {
      setFeedback("Carrossel excluído.");
      await load();
    } else {
      setFeedback("Não foi possível excluir o carrossel.");
    }
  }

  async function uploadImage(file: File) {
    if (!user) return;
    setUploading(true);
    setFeedback(null);
    const token = await user.getIdToken();
    const form = new FormData();
    form.append("file", file);
    form.append("entityPrefix", "home-carousels");
    try {
      const response = await fetch(`${API_URL}/api/admin/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!response.ok) throw new Error("Falha no upload");
      const result = (await response.json()) as { url?: string };
      if (!result.url) throw new Error("URL ausente na resposta");
      setNewImages((prev) => [...prev, result.url!]);
      setFeedback("Imagem enviada. Adicione pelo menos 3 para criar o carrossel.");
    } catch {
      setFeedback("Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (file) void uploadImage(file);
  }

  async function add() {
    if (!user || newImages.length < 3) {
      setFeedback("Um carrossel deve ter pelo menos 3 imagens.");
      return;
    }
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-carousels`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title: newTitle, subtitle: newSubtitle, images: newImages }),
    });
    if (response.ok) {
      setNewImages([]);
      setNewTitle("");
      setNewSubtitle("");
      setFeedback("Carrossel adicionado.");
      await load();
    } else {
      const data = await response.json();
      setFeedback(data.error || "Erro ao adicionar carrossel.");
    }
  }

  function moveImage(carouselId: string, index: number, direction: "up" | "down") {
    const carousel = carousels.find((c) => c.id === carouselId);
    if (!carousel) return;
    const images = [...carousel.images];
    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= images.length) return;
    [images[index], images[newIndex]] = [images[newIndex], images[index]];
    void update(carouselId, { images: images.map((image, order) => ({ ...image, order })) });
  }

  function toggleImage(carouselId: string, index: number) {
    const carousel = carousels.find((c) => c.id === carouselId);
    if (!carousel) return;
    const image = carousel.images[index];
    if (!image) return;
    const visibleCount = carousel.images.filter((item) => !item.hidden).length;
    if (!image.hidden && visibleCount <= 3) {
      setFeedback("Um carrossel deve manter pelo menos 3 imagens visíveis.");
      return;
    }
    void update(carouselId, { images: carousel.images.map((item, itemIndex) => itemIndex === index ? { ...item, hidden: !item.hidden } : item) });
  }

  async function removeImageFromCarousel(carouselId: string, index: number) {
    if (!user || !isSuperAdmin) {
      setFeedback("A exclusão definitiva de fotos exige superadmin.");
      return;
    }
    const carousel = carousels.find((c) => c.id === carouselId);
    if (!carousel) return;
    if (!window.confirm("Excluir esta foto definitivamente? Esta ação não pode ser desfeita.")) return;
    const token = await user.getIdToken();
    const response = await fetch(`${API_URL}/api/admin/home-carousels/${carouselId}/images/${index}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.ok) {
      const updated = (await response.json()) as Carousel;
      setCarousels((current) => current.map((item) => item.id === carouselId ? updated : item));
      setFeedback("Foto excluída.");
    } else {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setFeedback(data?.error || "Não foi possível excluir a foto.");
    }
  }

  if (loading || !user || isAdmin !== true) return <AdminPageSkeleton />;

  return (
    <main className={styles.wrapper}>
      <h1 className={styles.title}>Galerias de fotos da home</h1>
      <p className={styles.hint}>Galerias (carrosséis) exibidas na página inicial, após a introdução da paróquia.</p>

      <section className={styles.addRow}>
        <input className={styles.input} value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="Título do carrossel" aria-label="Título do carrossel" />
        <input className={styles.input} value={newSubtitle} onChange={(event) => setNewSubtitle(event.target.value)} placeholder="Subtítulo do carrossel (opcional)" aria-label="Subtítulo do carrossel" />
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
          <strong>{uploading ? "Enviando imagem…" : "Arraste fotos aqui para novo carrossel"}</strong>
          <span>ou toque para selecionar</span>
          <input
            ref={fileRef}
            className={styles.fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => handleFiles(event.target.files)}
          />
        </div>

        {newImages.length > 0 && (
          <div className={styles.imageGrid}>
            {newImages.map((img, idx) => (
              <div key={idx} className={styles.imageItem}>
                <img src={img} className={styles.imagePreview} alt="Nova" />
                <button className={`${styles.iconButton} ${styles.removeImage}`} onClick={() => setNewImages(newImages.filter((_, i) => i !== idx))} type="button">×</button>
              </div>
            ))}
          </div>
        )}

        <button className={styles.button} type="button" onClick={add} disabled={uploading || newImages.length < 3}>
          Criar carrossel com {newImages.length} {newImages.length === 1 ? "foto" : "fotos"}
        </button>
      </section>

      {feedback && <div className={styles.feedback} onClick={() => setFeedback(null)}>{feedback}</div>}

      <EditingPresenceBanner others={others} />

      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={3} />
      ) : (
      <div className={styles.list}>
        {carousels.map((carousel) => (
          <article className={styles.card} key={carousel.id}>
            <header className={styles.cardHeader}>
              <h2 className={styles.carouselTitle}>Carrossel #{carousel.id.slice(-4)}</h2>
              <div className={styles.carouselFields}>
                <label className={styles.fieldLabel}>
                  Título
                  <input
                    className={styles.input}
                    value={drafts[carousel.id]?.title ?? carousel.title}
                    onChange={(event) => updateDraft(carousel.id, "title", event.target.value)}
                    onFocus={() => setActiveId(carousel.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void saveMetadata(carousel.id);
                      }
                    }}
                    aria-label="Título do carrossel"
                    placeholder="Título"
                  />
                </label>
                <label className={styles.fieldLabel}>
                  Subtítulo
                  <input
                    className={styles.input}
                    value={drafts[carousel.id]?.subtitle ?? carousel.subtitle}
                    onChange={(event) => updateDraft(carousel.id, "subtitle", event.target.value)}
                    onFocus={() => setActiveId(carousel.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void saveMetadata(carousel.id);
                      }
                    }}
                    aria-label="Subtítulo do carrossel"
                    placeholder="Subtítulo"
                  />
                </label>
                {(() => {
                  const draft = drafts[carousel.id] ?? { title: carousel.title, subtitle: carousel.subtitle };
                  const dirty = draft.title !== carousel.title || draft.subtitle !== carousel.subtitle;
                  const state = saveStates[carousel.id];
                  return (
                    <div className={styles.saveRow}>
                      <button className={styles.saveButton} type="button" onClick={() => void saveMetadata(carousel.id)} disabled={!dirty || savingId !== null}>
                        {savingId === carousel.id ? "Salvando…" : "Salvar"}
                      </button>
                      {state && <span className={state.kind === "error" ? styles.errorMessage : styles.successMessage} role={state.kind === "error" ? "alert" : "status"}>{state.message}</span>}
                    </div>
                  );
                })()}
              </div>
              <div className={styles.carouselControls}>
                <label>
                  Ordem
                  <input
                    className={styles.smallInput}
                    type="number"
                    value={carousel.order}
                    onChange={(e) => void update(carousel.id, { order: Number(e.target.value) })}
                  />
                </label>
                <button className={styles.button} type="button" onClick={() => void update(carousel.id, { hidden: !carousel.hidden })}>
                  {carousel.hidden ? "Mostrar" : "Ocultar"}
                </button>
                {isSuperAdmin && (
                  <button className={styles.deleteButton} type="button" onClick={() => void removeCarousel(carousel.id)}>
                    Excluir
                  </button>
                )}
              </div>
            </header>

            <div className={styles.imageGrid}>
              {carousel.images.map((image, index) => (
                <div className={`${styles.imageItem} ${image.hidden ? styles.imageHidden : ""}`} key={`${carousel.id}-img-${image.order}`}>
                  <img
                    className={styles.imagePreview}
                    src={image.url}
                    alt={`Imagem ${index + 1} do carrossel "${carousel.title || carousel.id}"`}
                  />
                  <span className={styles.imageStatus}>{image.hidden ? "Oculta" : "Visível"}</span>
                  <div className={styles.imageOverlay}>
                    <button className={styles.iconButton} type="button" onClick={() => moveImage(carousel.id, index, "up")} disabled={index === 0} title="Mover para esquerda">
                      ←
                    </button>
                    <button className={styles.iconButton} type="button" onClick={() => moveImage(carousel.id, index, "down")} disabled={index === carousel.images.length - 1} title="Mover para direita">
                      →
                    </button>
                    <button className={styles.iconButton} type="button" onClick={() => toggleImage(carousel.id, index)} title={image.hidden ? "Mostrar foto" : "Ocultar foto"}>
                      {image.hidden ? "👁" : "◌"}
                    </button>
                    {isSuperAdmin && (
                      <button className={`${styles.iconButton} ${styles.removeImage}`} type="button" onClick={() => void removeImageFromCarousel(carousel.id, index)} title="Excluir foto definitivamente">
                        🗑
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </article>
        ))}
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
