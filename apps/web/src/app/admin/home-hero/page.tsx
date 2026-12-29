"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import CtaListEditor from "./CtaListEditor";
import type { HomeHeroDraft } from "./types";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./home-hero.module.css";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

const EMPTY_DRAFT: HomeHeroDraft = {
  title: "",
  subtitle: "",
  summary: "",
  featured: true,
  ctas: [],
};

/**
 * Tela de admin para editar o hero da home: título, subtítulo, resumo
 * (campos de texto livre) e a lista gerenciável de CTAs (texto do
 * botão + link, reordenar, ocultar/mostrar, excluir). Ver issue #41.
 * Segue o mesmo padrão visual/estrutural de /admin/noticias.
 */
export default function AdminHomeHeroPage() {
  const { user, loading, isAdmin } = useAdminAuth();
  const router = useRouter();

  const [draft, setDraft] = useState<HomeHeroDraft>(EMPTY_DRAFT);
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const { others } = useEditingPresence("home-hero", user && isAdmin === true ? "singleton" : null);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<HomeHeroDraft>();

  useEffect(() => {
    if (!loading && (!user || isAdmin !== true)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    (async () => {
      setFetching(true);
      const token = await user.getIdToken();
      const res = await fetch(`${API_URL}/api/admin/home-hero`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as HomeHeroDraft;
      setDraft({ ...data, featured: data.featured ?? true });
      setFetching(false);
    })();
  }, [user, isAdmin]);

  async function save() {
    if (!user) return;
    setSaving(true);
    setFeedback(null);
    const token = await user.getIdToken();
    const res = await runConflictAwareRequest(() =>
      fetch(`${API_URL}/api/admin/home-hero`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...draft, expectedUpdatedAt: draft.updatedAt }),
      })
    );
    setSaving(false);
    if (!res) return;
    if (res.ok) {
      const saved = (await res.json()) as HomeHeroDraft;
      setDraft(saved);
      setFeedback("Salvo.");
    } else {
      setFeedback("Erro ao salvar. Tente novamente.");
    }
  }

  if (loading || !user || isAdmin !== true) {
    return <AdminPageSkeleton />;
  }

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>Hero da home</h1>
      <p className={styles.hint}>
        Título, subtítulo, resumo e botões de ação exibidos no topo da página
        inicial.
      </p>

      <EditingPresenceBanner others={others} />

      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={3} />
      ) : (
        <div className={styles.form}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Título</span>
            <input
              type="text"
              className={styles.textInput}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Subtítulo</span>
            <input
              type="text"
              className={styles.textInput}
              value={draft.subtitle}
              onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Resumo</span>
            <textarea
              className={styles.textArea}
              rows={4}
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
            />
          </label>

          <label className={styles.checkboxField}>
            <input
              type="checkbox"
              checked={draft.featured}
              onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
            />
            <span>
              <strong>Hero destacado na home</strong>
              <small>Quando desmarcado, o hero não será exibido no topo da página inicial.</small>
            </span>
          </label>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Botões de ação (CTAs)</span>
            <CtaListEditor
              ctas={draft.ctas}
              onChange={(ctas) => setDraft({ ...draft, ctas })}
            />
          </div>

          <button type="button" className={styles.saveButton} onClick={save} disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
          {feedback && <p className={styles.feedback}>{feedback}</p>}
        </div>
      )}

      {conflict && (
        <ConflictModal
          updatedBy={conflict.latest.updatedBy}
          updatedAt={conflict.latest.updatedAt}
          onReload={async () => {
            dismissConflict();
            if (!user) return;
            const token = await user.getIdToken();
            const res = await fetch(`${API_URL}/api/admin/home-hero`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
              const data = (await res.json()) as HomeHeroDraft;
              setDraft({ ...data, featured: data.featured ?? true });
            }
          }}
          onCancel={dismissConflict}
        />
      )}
    </div>
  );
}
