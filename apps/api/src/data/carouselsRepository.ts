/**
 * Persistência administrativa dos carrosséis da Home.
 */
import { firestore } from "../firebaseAdmin";

const COLLECTION = "homeCarousels";

export interface HomeCarouselDoc {
  id: string;
  title: string;
  subtitle: string;
  images: string[];
  order: number;
  hidden: boolean;
}

function fromSnapshot(doc: FirebaseFirestore.DocumentSnapshot): HomeCarouselDoc | null {
  const data = doc.data();
  if (!data || !Array.isArray(data.images)) return null;
  return {
    id: doc.id,
    title: typeof data.title === "string" ? data.title : "",
    subtitle: typeof data.subtitle === "string" ? data.subtitle : "",
    images: data.images.filter((image): image is string => typeof image === "string" && image.trim().length > 0),
    order: typeof data.order === "number" ? data.order : 0,
    hidden: data.hidden === true,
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
      images: carousel.images,
      order: carousel.order,
      hidden: carousel.hidden,
    });
  }
  await batch.commit();
}

export async function createHomeCarousel(input: { title: string; subtitle: string; images: string[] }): Promise<HomeCarouselDoc> {
  const current = await listAllHomeCarousels();
  const order = current.length === 0 ? 0 : Math.max(...current.map((c) => c.order)) + 1;
  const ref = firestore.collection(COLLECTION).doc();
  const created = { id: ref.id, title: input.title, subtitle: input.subtitle, images: input.images, order, hidden: false };
  await ref.set({ title: created.title, subtitle: created.subtitle, images: created.images, order: created.order, hidden: created.hidden });
  return created;
}

export async function updateHomeCarousel(
  id: string,
  patch: Partial<Pick<HomeCarouselDoc, "title" | "subtitle" | "images" | "order" | "hidden">>
): Promise<HomeCarouselDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return null;
  await ref.update(patch);
  return getHomeCarousel(id);
}

export async function deleteHomeCarousel(id: string): Promise<boolean> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}
