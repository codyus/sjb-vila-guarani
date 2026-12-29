"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { mediaUrl } from "@/lib/media";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./sobre-padres.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

type AboutPriests = {
  title: string;
  subtitle: string;
  bio: string;
  imageUrl: string;
  updatedAt?: string;
  updatedBy?: string;
};

const EMPTY: AboutPriests = { title: "", subtitle: "", bio: "", imageUrl: "" };

/** Editor do singleton Firestore `siteConfig/sobrePadres`. */
export default function AdminAboutPriestsPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<AboutPriests>(EMPTY);
  const [fetching, setFetching] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { others } = useEditingPresence("sobre-padres", user && isAdmin === true ? "singleton" : null);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<AboutPriests>();

  useEffect(() => {
    if (!loading && (!user || isAdmin !== true)) router.replace("/admin/login");
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    void (async () => {
      setFetching(true);
      setFeedback(null);
      try {
        const token = await user.getIdToken();
        const response = await fetch(`${API_URL}/api/admin/sobre-padres`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error("Falha ao carregar");
        setDraft(await response.json() as AboutPriests);
      } catch {
        setFeedback("Não foi possível carregar a seção. Tente recarregar a página.");
      } finally {
        setFetching(false);
      }
    })();
  }, [user, isAdmin]);

  async function uploadImage(file: File) {
    if (!user) return;
    setUploading(true);
    setFeedback(null);
    try {
      const token = await user.getIdToken();
      const form = new FormData();
      form.append("file", file);
      form.append("entityPrefix", "sobre-padres");
      const response = await fetch(`${API_URL}/api/admin/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const result = await response.json() as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error);
      setDraft((current) => ({ ...current, imageUrl: result.url! }));
      setFeedback("Imagem enviada. Salve a seção para publicá-la.");
    } catch {
      setFeedback("Não foi possível enviar a imagem. Use PNG, JPEG, WebP ou GIF de até 8 MB.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    if (!user) return;
    setSaving(true);
    setFeedback(null);
    try {
      const token = await user.getIdToken();
      const response = await runConflictAwareRequest(() =>
        fetch(`${API_URL}/api/admin/sobre-padres`, {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...draft, expectedUpdatedAt: draft.updatedAt }),
        })
      );
      if (!response) return;
      const result = await response.json() as AboutPriests | { error?: string };
      if (!response.ok) throw new Error("error" in result ? result.error : undefined);
      setDraft(result as AboutPriests);
      setFeedback("Alterações salvas e registradas na auditoria.");
    } catch {
      setFeedback("Não foi possível salvar. Confira os campos e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !user || isAdmin !== true) return <AdminPageSkeleton />;

  return (
    <section className={styles.wrapper}>
      <h1>Sobre os Padres</h1>
      <p className={styles.hint}>Edite o texto e a imagem exibidos na home. PNG transparente é preservado exatamente como enviado.</p>
      <EditingPresenceBanner others={others} />
      {fetching ? <AdminPageSkeleton showHeading={false} rows={3} /> : <div className={styles.form}>
        <label>Título<input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
        <label>Subtítulo<input value={draft.subtitle} onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })} /></label>
        <label>Biografia<textarea rows={6} value={draft.bio} onChange={(event) => setDraft({ ...draft, bio: event.target.value })} /></label>
        <div className={styles.imageEditor}>
          <span>Imagem</span>
          {draft.imageUrl && <img className={styles.preview} src={draft.imageUrl.startsWith("http") ? draft.imageUrl : mediaUrl(draft.imageUrl)} alt="Prévia da seção Sobre os Padres" />}
          <div className={styles.imageActions}>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? "Enviando imagem…" : "Enviar imagem"}</button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(file); }} />
            <input aria-label="URL da imagem" value={draft.imageUrl} onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} placeholder="URL ou caminho da imagem" />
          </div>
        </div>
        <button className={styles.save} type="button" onClick={() => void save()} disabled={saving || uploading}>{saving ? "Salvando…" : "Salvar alterações"}</button>
        {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
      </div>}
      {conflict && (
        <ConflictModal
          updatedBy={conflict.latest.updatedBy}
          updatedAt={conflict.latest.updatedAt}
          onReload={async () => {
            dismissConflict();
            if (!user) return;
            const token = await user.getIdToken();
            const response = await fetch(`${API_URL}/api/admin/sobre-padres`, { headers: { Authorization: `Bearer ${token}` } });
            if (response.ok) setDraft(await response.json() as AboutPriests);
          }}
          onCancel={dismissConflict}
        />
      )}
    </section>
  );
}
