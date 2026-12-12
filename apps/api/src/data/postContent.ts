/** Conteúdo formatado editável dos posts de "Acontece na Paróquia". */
import { firestore } from "../firebaseAdmin";

const COLLECTION = "postContent";

export interface PostContent {
  contentHtml?: string;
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

export async function setPostContent(id: string, data: PostContent): Promise<void> {
  await firestore.collection(COLLECTION).doc(id).set(data, { merge: true });
}

/** Usada só pelo job de limpeza da lixeira ao excluir definitivamente um post. */
export async function deletePostContent(id: string): Promise<void> {
  await firestore.collection(COLLECTION).doc(id).delete();
}
