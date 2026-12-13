/**
 * Histórico de slugs de notícias (customPosts): toda vez que o slug de um
 * post muda (edição manual no admin), o slug antigo é gravado aqui
 * apontando para o id do post, para que a rota pública possa fazer um
 * redirect 301 amigável de SEO em vez de devolver 404 para quem ainda
 * tem o link antigo salvo/indexado.
 *
 * Doc id = o próprio slug antigo, para permitir lookup O(1) por get()
 * em vez de query. Se o mesmo slug antigo for reaproveitado de novo (raro),
 * o registro mais recente sobrescreve o anterior.
 */
import { firestore } from "../firebaseAdmin";

const COLLECTION = "postSlugRedirects";

export interface SlugRedirectDoc {
  /** id (sem o prefixo "custom-") do customPost para o qual este slug antigo deve redirecionar. */
  postId: string;
  createdAtMs: number;
}

export async function setSlugRedirect(oldSlug: string, postId: string): Promise<void> {
  if (!oldSlug || oldSlug === postId) return;
  await firestore
    .collection(COLLECTION)
    .doc(oldSlug)
    .set({ postId, createdAtMs: Date.now() } satisfies SlugRedirectDoc);
}

export async function findSlugRedirect(oldSlug: string): Promise<SlugRedirectDoc | null> {
  const doc = await firestore.collection(COLLECTION).doc(oldSlug).get();
  if (!doc.exists) return null;
  return doc.data() as SlugRedirectDoc;
}

/** Usado na checagem de unicidade de slug: um slug novo não pode "roubar" um slug que já redireciona para outro post. */
export async function listAllRedirectSlugs(): Promise<Set<string>> {
  const snapshot = await firestore.collection(COLLECTION).get();
  return new Set(snapshot.docs.map((doc) => doc.id));
}

/** Remove todos os redirects que apontam para um post (usado ao excluir definitivamente um post da lixeira). */
export async function deleteSlugRedirectsForPost(postId: string): Promise<void> {
  const snapshot = await firestore.collection(COLLECTION).where("postId", "==", postId).get();
  await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
}
