"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../AdminAuthContext";
import AdminPageSkeleton from "@/components/admin-page-skeleton/AdminPageSkeleton";
import { useEditingPresence } from "@/hooks/useEditingPresence";
import { useConflictAwareSave } from "@/hooks/useConflictAwareSave";
import EditingPresenceBanner from "@/components/editing-presence-banner/EditingPresenceBanner";
import ConflictModal from "@/components/conflict-modal/ConflictModal";
import styles from "./pastorais.module.css";

interface AdminPastoral {
  id: string;
  title: string;
  subtitle?: string;
  summary: string;
  order: number;
  hidden: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const EMPTY_DRAFT = { title: "", subtitle: "", summary: "" };

export default function AdminPastoraisPage() {
  const { user, loading, isAdmin, isSuperAdmin } = useAdminAuth();
  const router = useRouter();

  const [pastorais, setPastorais] = useState<AdminPastoral[]>([]);
  const [fetching, setFetching] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackIsError, setFeedbackIsError] = useState(false);
  const { others } = useEditingPresence("pastoral", creating ? null : selectedId);
  const { conflict, runConflictAwareRequest, dismissConflict } = useConflictAwareSave<AdminPastoral>();

  useEffect(() => {
    if (!loading && (!user || isAdmin === false)) {
      router.replace("/admin/login");
    }
  }, [loading, user, isAdmin, router]);

  async function load() {
    if (!user) return;
    setFetching(true);
    const token = await user.getIdToken();
    const res = await fetch(`${API_URL}/api/admin/pastorais`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as AdminPastoral[];
    setPastorais(data.sort((a, b) => a.order - b.order));
    setFetching(false);
  }

  useEffect(() => {
    if (!user || isAdmin !== true) return;
    load();
  }, [user, isAdmin]);

  const selectedPastoral = useMemo(
    () => pastorais.find((p) => p.id === selectedId) ?? null,
    [pastorais, selectedId]
  );

  function openEditor(pastoral: AdminPastoral) {
    setSelectedId(pastoral.id);
    setCreating(false);
    setDraft({
      title: pastoral.title,
      subtitle: pastoral.subtitle ?? "",
      summary: pastoral.summary,
    });
    setFeedback(null);
  }

  function openCreate() {
    setSelectedId(null);
    setCreating(true);
    setDraft(EMPTY_DRAFT);
    setFeedback(null);
  }

  function showFeedback(message: string, isError: boolean) {
    setFeedback(message);
    setFeedbackIsError(isError);
  }

  async function authFetch(path: string, init: RequestInit = {}) {
    const token = await user!.getIdToken();
    return fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
  }

  async function save() {
    if (!user) return;
    if (!draft.title.trim() || !draft.summary.trim()) {
      showFeedback("Título e resumo são obrigatórios.", true);
      return;
    }
    setSaving(true);
    try {
      if (creating) {
        const res = await authFetch("/api/admin/pastorais", {
          method: "POST",
          body: JSON.stringify({
            title: draft.title,
            subtitle: draft.subtitle || undefined,
            summary: draft.summary,
          }),
        });
        if (!res.ok) throw new Error();
        const created = (await res.json()) as AdminPastoral;
        await load();
        setSelectedId(created.id);
        setCreating(false);
        showFeedback("Pastoral criada.", false);
      } else if (selectedPastoral) {
        const res = await runConflictAwareRequest(() =>
          authFetch(`/api/admin/pastorais/${selectedPastoral.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              title: draft.title,
              subtitle: draft.subtitle || "",
              summary: draft.summary,
              expectedUpdatedAt: selectedPastoral.updatedAt,
            }),
          })
        );
        if (!res) return;
        if (!res.ok) throw new Error();
        await load();
        showFeedback("Salvo.", false);
      }
    } catch {
      showFeedback("Erro ao salvar. Tente novamente.", true);
    } finally {
      setSaving(false);
    }
  }

  async function toggleHidden(pastoral: AdminPastoral) {
    if (!user) return;
    try {
      const res = await authFetch(`/api/admin/pastorais/${pastoral.id}`, {
        method: "PATCH",
        body: JSON.stringify({ hidden: !pastoral.hidden }),
      });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      showFeedback("Erro ao alterar visibilidade.", true);
    }
  }

  async function move(pastoral: AdminPastoral, direction: -1 | 1) {
    if (!user) return;
    const sorted = [...pastorais].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex((p) => p.id === pastoral.id);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= sorted.length) return;
    const reordered = [...sorted];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    try {
      const res = await authFetch("/api/admin/pastorais/reorder/all", {
        method: "PATCH",
        body: JSON.stringify({ orderedIds: reordered.map((p) => p.id) }),
      });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      showFeedback("Erro ao reordenar.", true);
    }
  }

  async function remove() {
    if (!user || !selectedPastoral) return;
    if (!window.confirm(`Excluir a pastoral "${selectedPastoral.title}"? Esta ação não pode ser desfeita.`)) {
      return;
    }
    try {
      const res = await authFetch(`/api/admin/pastorais/${selectedPastoral.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error();
      setSelectedId(null);
      await load();
      showFeedback("Pastoral excluída.", false);
    } catch {
      showFeedback("Erro ao excluir.", true);
    }
  }

  if (loading || !user || isAdmin !== true) {
    return <AdminPageSkeleton />;
  }

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <span className={styles.eyebrow}>Conteúdo público</span>
        <h1>Pastorais</h1>
        <p>
          Gerencie título, subtítulo e resumo de cada pastoral exibida na página
          pública. Ocultar/mostrar e reordenar exigem papel de administrador;
          excluir exige superadministrador.
        </p>
      </div>

      <div className={styles.topBar}>
        <button type="button" className={styles.primaryButton} onClick={openCreate}>
          + Nova pastoral
        </button>
      </div>

      {fetching ? (
        <AdminPageSkeleton showHeading={false} rows={3} />
      ) : (
        <div className={styles.layout}>
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <h2>Pastorais cadastradas</h2>
              <span className={styles.countBadge}>{pastorais.length}</span>
            </div>

            {pastorais.length === 0 ? (
              <p className={styles.emptyState}>Nenhuma pastoral cadastrada ainda.</p>
            ) : (
              <ul className={styles.list}>
                {pastorais.map((pastoral, index) => (
                  <li key={pastoral.id}>
                    <div
                      className={`${styles.listItem} ${selectedId === pastoral.id ? styles.listItemActive : ""} ${pastoral.hidden ? styles.listItemHidden : ""}`}
                    >
                      <button
                        type="button"
                        className={styles.listItemInfo}
                        onClick={() => openEditor(pastoral)}
                      >
                        <span className={styles.listItemTitle}>{pastoral.title}</span>
                        <span className={styles.listItemMeta}>
                          {pastoral.hidden ? "Oculta" : "Visível"} · ordem {pastoral.order}
                        </span>
                      </button>
                      <div className={styles.reorderButtons}>
                        <button
                          type="button"
                          className={styles.reorderButton}
                          onClick={() => move(pastoral, -1)}
                          disabled={index === 0}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className={styles.reorderButton}
                          onClick={() => move(pastoral, 1)}
                          disabled={index === pastorais.length - 1}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className={styles.panel}>
            {creating || selectedPastoral ? (
              <>
                <h2 className={styles.editorTitle}>
                  {creating ? "Nova pastoral" : selectedPastoral?.title}
                </h2>

                <EditingPresenceBanner others={others} />

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pastoral-title">
                    Título
                  </label>
                  <input
                    id="pastoral-title"
                    className={styles.input}
                    value={draft.title}
                    onChange={(event) => setDraft((d) => ({ ...d, title: event.target.value }))}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pastoral-subtitle">
                    Subtítulo (opcional)
                  </label>
                  <input
                    id="pastoral-subtitle"
                    className={styles.input}
                    value={draft.subtitle}
                    onChange={(event) => setDraft((d) => ({ ...d, subtitle: event.target.value }))}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="pastoral-summary">
                    Resumo
                  </label>
                  <textarea
                    id="pastoral-summary"
                    className={styles.textarea}
                    value={draft.summary}
                    onChange={(event) => setDraft((d) => ({ ...d, summary: event.target.value }))}
                  />
                </div>

                <div className={styles.actions}>
                  <button type="button" className={styles.primaryButton} onClick={save} disabled={saving}>
                    {saving ? "Salvando…" : "Salvar"}
                  </button>
                  {selectedPastoral && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={() => toggleHidden(selectedPastoral)}
                    >
                      {selectedPastoral.hidden ? "Mostrar" : "Ocultar"}
                    </button>
                  )}
                  {selectedPastoral && isSuperAdmin === true && (
                    <button type="button" className={styles.dangerButton} onClick={remove}>
                      Excluir
                    </button>
                  )}
                </div>

                {feedback && (
                  <p className={feedbackIsError ? styles.feedbackError : styles.feedback}>{feedback}</p>
                )}
              </>
            ) : (
              <p className={styles.editorEmpty}>Selecione uma pastoral na lista para editar, ou crie uma nova.</p>
            )}
          </div>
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
    </div>
  );
}
