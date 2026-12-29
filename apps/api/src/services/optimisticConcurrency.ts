/**
 * Helper compartilhado para proteção contra sobrescrita (optimistic
 * concurrency) nas rotas administrativas de update/patch/put.
 *
 * Cada entidade editável grava `updatedAt` (ISO string) e `updatedBy`
 * (e-mail do admin) em toda escrita. O frontend sempre manda de volta,
 * no corpo do PATCH/PUT, o `expectedUpdatedAt` capturado no momento em
 * que carregou o item para editar. Se o valor atual no banco já for
 * diferente (outra pessoa salvou entre o load e o save), a escrita não
 * é aplicada e a rota deve responder 409 com o documento atual.
 */

export function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Retorna `true` quando há conflito: o cliente enviou `expectedUpdatedAt`
 * e ele não bate com o `updatedAt` atual do documento. Quando o cliente
 * não manda `expectedUpdatedAt` (retrocompatibilidade), nunca há conflito.
 */
export function hasUpdateConflict(currentUpdatedAt: string | undefined, expectedUpdatedAt: unknown): boolean {
  if (expectedUpdatedAt === undefined || expectedUpdatedAt === null) return false;
  if (typeof expectedUpdatedAt !== "string") return false;
  if (currentUpdatedAt === undefined) return false;
  return currentUpdatedAt !== expectedUpdatedAt;
}
