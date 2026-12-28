/**
 * Cache em memória (por instância/processo) da listagem pública de
 * notícias (GET /api/posts), para evitar recalcular/reler o Firestore a
 * cada requisição (a listagem é a mesma para todo mundo, não há nada
 * por-usuário). TTL curto (5 min) porque o conteúdo muda com frequência
 * (novas notícias, edição, exclusão).
 *
 * Invalidado explicitamente em toda escrita de post (criação, edição,
 * exclusão, mudança de slug, conteúdo ou meta) feita por qualquer rota
 * admin ou script — ver chamadas a `invalidatePostsListCache()` em
 * data/customPosts.ts, data/postMeta.ts e data/postContent.ts.
 *
 * Não sobrevive a redeploy/múltiplas instâncias (Cloud Run stateless) —
 * isso é aceitável aqui: pior caso é uma instância nova recalcular uma
 * vez; não há inconsistência visível ao usuário final.
 */
const TTL_MS = 5 * 60 * 1000;

let cachedData: unknown = null;
let expiresAtMs = 0;

export function getCachedPostsList<T>(): T | null {
  if (cachedData === null) return null;
  if (Date.now() > expiresAtMs) {
    cachedData = null;
    return null;
  }
  return cachedData as T;
}

export function setCachedPostsList<T>(data: T): void {
  cachedData = data;
  expiresAtMs = Date.now() + TTL_MS;
}

export function invalidatePostsListCache(): void {
  cachedData = null;
  expiresAtMs = 0;
}
