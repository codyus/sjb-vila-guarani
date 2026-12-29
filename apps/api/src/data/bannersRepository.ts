/**
 * Persistência administrativa dos banners da Home.
 * A coleção Firestore só guarda overrides; enquanto não houver override,
 * a API pública usa os banners extraídos do conteúdo legado.
 */
import { firestore } from "../firebaseAdmin";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "homeBanners";

export interface HomeBannerDoc {
  id: string;
  image: string;
  order: number;
  hidden: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

function fromSnapshot(doc: FirebaseFirestore.DocumentSnapshot): HomeBannerDoc | null {
  const data = doc.data();
  if (!data || typeof data.image !== "string") return null;
  return {
    id: doc.id,
    image: data.image,
    order: typeof data.order === "number" ? data.order : 0,
    hidden: data.hidden === true,
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : undefined,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : undefined,
  };
}

export async function listAllHomeBanners(): Promise<HomeBannerDoc[]> {
  const snapshot = await firestore.collection(COLLECTION).get();
  return snapshot.docs
    .map(fromSnapshot)
    .filter((banner): banner is HomeBannerDoc => banner !== null)
    .sort((a, b) => a.order - b.order);
}

export async function getHomeBanner(id: string): Promise<HomeBannerDoc | null> {
  return fromSnapshot(await firestore.collection(COLLECTION).doc(id).get());
}

export async function setHomeBanners(banners: HomeBannerDoc[]): Promise<void> {
  const batch = firestore.batch();
  for (const banner of banners) {
    batch.set(firestore.collection(COLLECTION).doc(banner.id), {
      image: banner.image,
      order: banner.order,
      hidden: banner.hidden,
    });
  }
  await batch.commit();
}

export async function createHomeBanner(input: { image: string }, updatedBy?: string): Promise<HomeBannerDoc> {
  const current = await listAllHomeBanners();
  const order = current.length === 0 ? 0 : Math.max(...current.map((banner) => banner.order)) + 1;
  const ref = firestore.collection(COLLECTION).doc();
  const created: HomeBannerDoc = { id: ref.id, image: input.image, order, hidden: false, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) };
  await ref.set({ image: created.image, order: created.order, hidden: created.hidden, updatedAt: created.updatedAt, ...(updatedBy ? { updatedBy } : {}) });
  return created;
}

export async function updateHomeBanner(
  id: string,
  patch: Partial<Pick<HomeBannerDoc, "image" | "order" | "hidden">>,
  updatedBy?: string
): Promise<HomeBannerDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return null;
  await ref.update({ ...patch, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) });
  return getHomeBanner(id);
}

export async function deleteHomeBanner(id: string): Promise<boolean> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}
