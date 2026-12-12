/**
 * Persistência de notícias criadas inteiramente pelo admin (diferente de
 * postMeta/postContent, que só guardam overrides para posts vindos do
 * scraping legado em data/extracted.json). Guardadas no Firestore, em
 * formato já compatível com BlogPost (ver data/repository.ts), para que o
 * merge nas rotas públicas e de admin seja transparente.
 */
import { firestore } from "../firebaseAdmin";

const COLLECTION = "customPosts";

export interface CustomPostDoc {
  id: string;
  slug: string;
  title: string;
  /** Subtítulo opcional, exibido como linha de apoio abaixo do título. */
  subtitle?: string;
  dateText: string;
  dateISO: string;
  author?: string;
  image?: string | null;
  /** Galeria completa (inclui a capa em `image`). Usada por posts importados em massa com várias fotos. */
  images?: string[];
  /** Slug original no WordPress, preenchido só por posts migrados — usado para evitar reimportação duplicada. */
  legacySlug?: string;
  createdAtMs: number;
}

function slugify(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

function fromSnapshot(doc: FirebaseFirestore.DocumentSnapshot): CustomPostDoc | null {
  const data = doc.data();
  if (!data || typeof data.title !== "string") return null;
  return {
    id: doc.id,
    slug: typeof data.slug === "string" ? data.slug : doc.id,
    title: data.title,
    subtitle: typeof data.subtitle === "string" ? data.subtitle : undefined,
    dateText: typeof data.dateText === "string" ? data.dateText : "",
    dateISO: typeof data.dateISO === "string" ? data.dateISO : new Date().toISOString(),
    author: typeof data.author === "string" ? data.author : undefined,
    image: typeof data.image === "string" ? data.image : null,
    images: Array.isArray(data.images) ? data.images.filter((u): u is string => typeof u === "string") : undefined,
    legacySlug: typeof data.legacySlug === "string" ? data.legacySlug : undefined,
    createdAtMs: typeof data.createdAtMs === "number" ? data.createdAtMs : 0,
  };
}

export async function listAllCustomPosts(): Promise<CustomPostDoc[]> {
  const snapshot = await firestore.collection(COLLECTION).get();
  return snapshot.docs
    .map(fromSnapshot)
    .filter((post): post is CustomPostDoc => post !== null)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function getCustomPost(id: string): Promise<CustomPostDoc | null> {
  return fromSnapshot(await firestore.collection(COLLECTION).doc(id).get());
}

/** Gera um slug único entre os posts personalizados já existentes (não precisa checar contra os legados: o prefixo "custom-" no id já evita colisão de rota). */
async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || "noticia";
  const existing = new Set((await listAllCustomPosts()).map((p) => p.slug));
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

export async function createCustomPost(input: {
  title: string;
  subtitle?: string;
  author?: string;
  image?: string | null;
}): Promise<CustomPostDoc> {
  const ref = firestore.collection(COLLECTION).doc();
  const now = new Date();
  const created: CustomPostDoc = {
    id: ref.id,
    slug: await uniqueSlug(input.title),
    title: input.title,
    subtitle: input.subtitle,
    dateText: now.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }),
    dateISO: now.toISOString(),
    author: input.author,
    image: input.image ?? null,
    createdAtMs: now.getTime(),
  };
  await ref.set({
    slug: created.slug,
    title: created.title,
    subtitle: created.subtitle ?? null,
    dateText: created.dateText,
    dateISO: created.dateISO,
    author: created.author ?? null,
    image: created.image,
    createdAtMs: created.createdAtMs,
  });
  return created;
}

export async function updateCustomPost(
  id: string,
  patch: Partial<Pick<CustomPostDoc, "title" | "subtitle" | "image" | "author">>
): Promise<CustomPostDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return null;
  await ref.update(patch);
  return getCustomPost(id);
}

export async function deleteCustomPost(id: string): Promise<boolean> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return false;
  await ref.delete();
  return true;
}

/**
 * Cria um custom post preservando dados originais (slug, data, galeria) —
 * usado pelo migrador em massa de "Acontece na Paróquia" (ver
 * apps/api/scripts/migrate_posts_to_cms.ts), que precisa manter URLs e
 * datas já indexadas/compartilhadas, diferente de createCustomPost()
 * (usado pela tela de admin, que sempre gera slug/data novos).
 */
export async function createMigratedCustomPost(input: {
  slug: string;
  title: string;
  dateText: string;
  dateISO: string;
  author?: string;
  image?: string | null;
  images?: string[];
  legacySlug: string;
}): Promise<CustomPostDoc> {
  const ref = firestore.collection(COLLECTION).doc();
  const now = new Date();
  const created: CustomPostDoc = {
    id: ref.id,
    slug: input.slug,
    title: input.title,
    dateText: input.dateText,
    dateISO: input.dateISO,
    author: input.author,
    image: input.image ?? null,
    images: input.images,
    legacySlug: input.legacySlug,
    createdAtMs: now.getTime(),
  };
  await ref.set({
    slug: created.slug,
    title: created.title,
    dateText: created.dateText,
    dateISO: created.dateISO,
    author: created.author ?? null,
    image: created.image,
    images: created.images ?? [],
    legacySlug: created.legacySlug,
    createdAtMs: created.createdAtMs,
  });
  return created;
}

/** Usado pelo migrador para checar idempotência antes de reimportar um slug já migrado. */
export async function findCustomPostByLegacySlug(legacySlug: string): Promise<CustomPostDoc | null> {
  const snapshot = await firestore.collection(COLLECTION).where("legacySlug", "==", legacySlug).limit(1).get();
  if (snapshot.empty) return null;
  return fromSnapshot(snapshot.docs[0]);
}
