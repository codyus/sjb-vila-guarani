/** Conteúdo formatado editável dos posts de "Acontece na Paróquia". */
import { firestore } from "../firebaseAdmin";
import { setCustomPostExcerpt } from "./customPosts";
import { invalidatePostsListCache } from "../services/postsListCache";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "postContent";

export interface PostContent {
  contentHtml?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export async function getPostContent(id: string): Promise<PostContent | undefined> {
  const doc = await firestore.collection(COLLECTION).doc(id).get();
  return doc.exists ? (doc.data() as PostContent) : undefined;
}

export async function getAllPostContent(): Promise<Record<string, PostContent>> {
  const snapshot = await firestore.collection(COLLECTION).get();
  const result: Record<string, PostContent> = {};
  snapshot.forEach((doc) => {
    result[doc.id] = doc.data() as PostContent;
  });
  return result;
}

export async function setPostContent(id: string, data: PostContent, updatedBy?: string): Promise<void> {
  await firestore
    .collection(COLLECTION)
    .doc(id)
    .set({ ...data, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) }, { merge: true });
  invalidatePostsListCache();
  // Mantém customPosts.excerpt em sincronia (usado pela listagem e por
  // notícias relacionadas sem precisar reler postContent — ver
  // data/customPosts.ts).
  if (id.startsWith("custom-") && typeof data.contentHtml === "string") {
    await setCustomPostExcerpt(id.slice("custom-".length), data.contentHtml);
  }
}

/** Usada só pelo job de limpeza da lixeira ao excluir definitivamente um post. */
export async function deletePostContent(id: string): Promise<void> {
  await firestore.collection(COLLECTION).doc(id).delete();
  invalidatePostsListCache();
}
