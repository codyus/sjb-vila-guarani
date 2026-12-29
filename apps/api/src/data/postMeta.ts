/**
 * Camada de persistência para metadados editáveis dos posts de
 * "Acontece na Paróquia" (resumo gerado por IA e notícias
 * relacionadas). Diferente de data/repository.ts (dados do scraping,
 * somente leitura), isso é salvo no Firestore — único jeito de ter
 * persistência real em produção, já que o Cloud Run roda containers
 * stateless/efêmeros e não sobrevive a redeploys ou múltiplas
 * instâncias escrevendo em arquivo local.
 */
import { firestore } from "../firebaseAdmin";
import { setCustomPostHiddenMirror } from "./customPosts";
import { invalidatePostsListCache } from "../services/postsListCache";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "postMeta";

export interface PostMeta {
  summary?: string;
  relatedIds?: string[];
  /** When true, the post remains stored but is excluded from public listings. */
  hidden?: boolean;
  /**
   * Epoch ms de quando o post foi movido para a lixeira pelo admin, ou
   * `null`/ausente quando não está na lixeira. Um job diário (meia-noite)
   * exclui definitivamente (e limpa recursos relacionados) os posts com
   * mais de 7 dias aqui — ver scripts/cleanup_trashed_posts.ts.
   */
  deletedAtMs?: number | null;
  updatedAt?: string;
  updatedBy?: string;
}

export async function getPostMeta(id: string): Promise<PostMeta | undefined> {
  const doc = await firestore.collection(COLLECTION).doc(id).get();
  return doc.exists ? (doc.data() as PostMeta) : undefined;
}

export async function getAllPostMeta(): Promise<Record<string, PostMeta>> {
  const snapshot = await firestore.collection(COLLECTION).get();
  const result: Record<string, PostMeta> = {};
  snapshot.forEach((doc) => {
    result[doc.id] = doc.data() as PostMeta;
  });
  return result;
}

export async function setPostMeta(id: string, data: PostMeta, updatedBy?: string): Promise<void> {
  await firestore
    .collection(COLLECTION)
    .doc(id)
    .set({ ...data, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) }, { merge: true });
  invalidatePostsListCache();
  // Mantém customPosts.hidden em sincronia (usado pela query de
  // relacionadas sem precisar ler postMeta de cada candidato — ver
  // data/customPosts.ts).
  if (id.startsWith("custom-") && data.hidden !== undefined) {
    await setCustomPostHiddenMirror(id.slice("custom-".length), data.hidden);
  }
}

/**
 * Apaga um documento de postMeta inteiro (usado só pelo job de limpeza da
 * lixeira, depois de excluir definitivamente um post custom-* — nesse caso
 * não sobra nada para "esconder", então o doc de meta pode sumir também).
 */
export async function deletePostMeta(id: string): Promise<void> {
  await firestore.collection(COLLECTION).doc(id).delete();
  invalidatePostsListCache();
}
