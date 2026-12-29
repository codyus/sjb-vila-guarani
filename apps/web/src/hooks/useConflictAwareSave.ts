"use client";

/**
 * Padrão reaproveitável de "proteção contra sobrescrita" (optimistic
 * concurrency) para os formulários de edição do admin. Ao carregar um
 * item, guarde seu `updatedAt`; ao salvar, mande esse valor de volta
 * como `expectedUpdatedAt` no corpo da requisição. Se o backend
 * responder 409 (outra pessoa já salvou uma versão mais nova), este
 * hook guarda o conflito para a tela renderizar o aviso/modal, sem
 * aplicar o salvamento local.
 */
import { useState } from "react";

export interface ConflictInfo<T = unknown> {
  /** Documento mais recente devolvido pelo backend no 409. */
  latest: T & { updatedAt?: string; updatedBy?: string };
}

export function useConflictAwareSave<T extends { updatedAt?: string; updatedBy?: string } = Record<string, unknown>>() {
  const [conflict, setConflict] = useState<ConflictInfo<T> | null>(null);

  /**
   * Executa `performRequest` (um fetch autenticado de PATCH/PUT que já
   * inclui `expectedUpdatedAt` no corpo) e detecta conflito via status 409.
   * Retorna a Response normalmente quando não há conflito, ou `null`
   * quando houve conflito (já guardado em `conflict`, nada mais a fazer).
   */
  async function runConflictAwareRequest(performRequest: () => Promise<Response>): Promise<Response | null> {
    const res = await performRequest();
    if (res.status === 409) {
      const data = (await res.json().catch(() => ({}))) as { latest?: T & { updatedAt?: string; updatedBy?: string } };
      setConflict({ latest: (data.latest ?? {}) as T & { updatedAt?: string; updatedBy?: string } });
      return null;
    }
    return res;
  }

  function dismissConflict() {
    setConflict(null);
  }

  return { conflict, runConflictAwareRequest, dismissConflict, setConflict };
}
