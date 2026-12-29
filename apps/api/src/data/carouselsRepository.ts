/**
 * Persistência administrativa dos carrosséis da Home.
 */
import { firestore } from "../firebaseAdmin";
import { nowIso } from "../services/optimisticConcurrency";

const COLLECTION = "homeCarousels";

export interface HomeCarouselImage {
  url: string;
  order: number;
  hidden: boolean;
}

export interface HomeCarouselDoc {
  id: string;
  title: string;
  subtitle: string;
  images: HomeCarouselImage[];
  order: number;
  hidden: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export function normalizeCarouselImages(input: unknown[]): HomeCarouselImage[] {
  return input
    .map((image, index) => {
      if (typeof image === "string" && image.trim()) {
        return { url: image.trim(), order: index, hidden: false };
      }
      if (typeof image !== "object" || image === null) return null;
      const value = image as Record<string, unknown>;
      if (typeof value.url !== "string" || !value.url.trim()) return null;
      return {
        url: value.url.trim(),
        order: index,
        hidden: value.hidden === true,
      };
    })
    .filter((image): image is HomeCarouselImage => image !== null);
}

function fromSnapshot(doc: FirebaseFirestore.DocumentSnapshot): HomeCarouselDoc | null {
  const data = doc.data();
  if (!data || !Array.isArray(data.images)) return null;
  return {
    id: doc.id,
    title: typeof data.title === "string" ? data.title : "",
    subtitle: typeof data.subtitle === "string" ? data.subtitle : "",
    images: normalizeCarouselImages(data.images),
    order: typeof data.order === "number" ? data.order : 0,
    hidden: data.hidden === true,
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : undefined,
    updatedBy: typeof data.updatedBy === "string" ? data.updatedBy : undefined,
  };
}

export async function listAllHomeCarousels(): Promise<HomeCarouselDoc[]> {
  const snapshot = await firestore.collection(COLLECTION).get();
  return snapshot.docs
    .map(fromSnapshot)
    .filter((c): c is HomeCarouselDoc => c !== null)
    .sort((a, b) => a.order - b.order);
}

export async function getHomeCarousel(id: string): Promise<HomeCarouselDoc | null> {
  return fromSnapshot(await firestore.collection(COLLECTION).doc(id).get());
}

export async function setHomeCarousels(carousels: HomeCarouselDoc[]): Promise<void> {
  const batch = firestore.batch();
  for (const carousel of carousels) {
    batch.set(firestore.collection(COLLECTION).doc(carousel.id), {
      title: carousel.title,
      subtitle: carousel.subtitle,
      images: normalizeCarouselImages(carousel.images),
      order: carousel.order,
      hidden: carousel.hidden,
    });
  }
  await batch.commit();
}

export async function createHomeCarousel(
  input: { title: string; subtitle: string; images: unknown[] },
  updatedBy?: string
): Promise<HomeCarouselDoc> {
  const current = await listAllHomeCarousels();
  const order = current.length === 0 ? 0 : Math.max(...current.map((c) => c.order)) + 1;
  const ref = firestore.collection(COLLECTION).doc();
  const created: HomeCarouselDoc = {
    id: ref.id,
    title: input.title,
    subtitle: input.subtitle,
    images: normalizeCarouselImages(input.images),
    order,
    hidden: false,
    updatedAt: nowIso(),
    ...(updatedBy ? { updatedBy } : {}),
  };
  await ref.set({
    title: created.title,
    subtitle: created.subtitle,
    images: created.images,
    order: created.order,
    hidden: created.hidden,
    updatedAt: created.updatedAt,
    ...(updatedBy ? { updatedBy } : {}),
  });
  return created;
}

export async function updateHomeCarousel(
  id: string,
  patch: Partial<Pick<HomeCarouselDoc, "title" | "subtitle" | "images" | "order" | "hidden">>,
  updatedBy?: string
): Promise<HomeCarouselDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return null;
  const storedPatch = patch.images ? { ...patch, images: normalizeCarouselImages(patch.images) } : patch;
  await ref.update({ ...storedPatch, updatedAt: nowIso(), ...(updatedBy ? { updatedBy } : {}) });
  return getHomeCarousel(id);
}

export async function deleteHomeCarouselImage(id: string, imageIndex: number): Promise<HomeCarouselDoc | null> {
  const carousel = await getHomeCarousel(id);
  if (!carousel || imageIndex < 0 || imageIndex >= carousel.images.length) return null;
  const images = carousel.images.filter((_image, index) => index !== imageIndex);
  await firestore.collection(COLLECTION).doc(id).update({ images: normalizeCarouselImages(images) });
  return getHomeCarousel(id);
}

export async function deleteHomeCarousel(id: string): Promise<boolean> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}
