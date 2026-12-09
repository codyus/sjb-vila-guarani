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

const COLLECTION = "postMeta";

export interface PostMeta {
  summary?: string;
  relatedIds?: string[];
  /** When true, the post remains stored but is excluded from public listings. */
  hidden?: boolean;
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

export async function setPostMeta(id: string, data: PostMeta): Promise<void> {
  await firestore.collection(COLLECTION).doc(id).set(data, { merge: true });
}
