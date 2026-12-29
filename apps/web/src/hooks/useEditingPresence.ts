"use client";

/**
 * Avisa quando outro admin já está editando a mesma entidade agora
 * (sacramento, post, home-hero etc), para reduzir o risco de duas
 * pessoas sobrescreverem uma à outra sem perceber.
 *
 * Enquanto `entityId` não for null, dispara um heartbeat autenticado a
 * cada 15s (e imediatamente ao montar/trocar de entityId). Ao
 * desmontar ou quando entityId virar null/mudar, libera a própria
 * sessão (fire-and-forget, não bloqueia a navegação).
 */
import { useEffect, useState } from "react";
import { useAdminAuth } from "@/app/admin/AdminAuthContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const HEARTBEAT_INTERVAL_MS = 15_000;

export interface EditingPresenceEntry {
  by: string;
  lastSeen: string;
}

export function useEditingPresence(entityType: string, entityId: string | null) {
  const { user } = useAdminAuth();
  const [others, setOthers] = useState<EditingPresenceEntry[]>([]);

  useEffect(() => {
    if (!user || !entityId) {
      setOthers([]);
      return;
    }

    let cancelled = false;

    async function heartbeat() {
      try {
        const token = await user!.getIdToken();
        const res = await fetch(`${API_URL}/api/admin/editing/${entityType}/${entityId}/heartbeat`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { others?: EditingPresenceEntry[] };
        if (!cancelled) setOthers(data.others ?? []);
      } catch {
        // Presença é só um aviso complementar — falha de rede aqui não deve travar o editor.
      }
    }

    heartbeat();
    const interval = setInterval(heartbeat, HEARTBEAT_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
      user!
        .getIdToken()
        .then((token) =>
          fetch(`${API_URL}/api/admin/editing/${entityType}/${entityId}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          })
        )
        .catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, entityType, entityId]);

  return { others };
}
