/**
 * Persistência de notícias criadas inteiramente pelo admin (diferente de
 * postMeta/postContent, que só guardam overrides para posts vindos do
 * scraping legado em data/extracted.json). Guardadas no Firestore, em
 * formato já compatível com BlogPost (ver data/repository.ts), para que o
 * merge nas rotas públicas e de admin seja transparente.
 */
import crypto from "crypto";
import { firestore } from "../firebaseAdmin";
import { findSlugRedirect, listAllRedirectSlugs, setSlugRedirect } from "./postSlugRedirects";
import { getBlogPosts } from "./repository";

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
  /**
   * Quando `false`, a notícia existe no admin mas não aparece nas rotas
   * públicas (listagem/detalhe) — só é visível via link de prévia com
   * `previewToken`. Posts antigos (sem este campo no Firestore) são
   * tratados como publicados, para não sumir do site em produção.
   */
  published: boolean;
  /** Token opaco usado no link de prévia pública (`?preview=<token>`), gerado uma vez por post. */
  previewToken: string;
  createdAtMs: number;
}

export function slugify(title: string): string {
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
    // Posts criados antes deste campo existir não têm `published` salvo —
    // tratamos como publicados para não sumirem do site em produção.
    published: typeof data.published === "boolean" ? data.published : true,
    previewToken: typeof data.previewToken === "string" ? data.previewToken : "",
    createdAtMs: typeof data.createdAtMs === "number" ? data.createdAtMs : 0,
  };
}

function generatePreviewToken(): string {
  return crypto.randomBytes(16).toString("hex");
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

/**
 * Gera um slug único a partir de um texto (título, ou um slug digitado
 * manualmente no admin). Checa colisão contra: outros customPosts (exceto
 * `excludeId`, para permitir editar um post mantendo o próprio slug),
 * posts legados do scraping, e slugs que já são redirects de outro post
 * (para não "roubar" uma URL antiga que ainda aponta pra outro lugar).
 * Em caso de colisão, acrescenta -2, -3... até achar um livre.
 */
export async function generateUniqueSlug(input: string, excludeId?: string): Promise<string> {
  const base = slugify(input) || "noticia";
  const [customPosts, redirectSlugs] = await Promise.all([listAllCustomPosts(), listAllRedirectSlugs()]);
  const existing = new Set([
    ...customPosts.filter((p) => p.id !== excludeId).map((p) => p.slug),
    ...getBlogPosts().map((p) => p.slug),
    ...redirectSlugs,
  ]);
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
    slug: await generateUniqueSlug(input.title),
    title: input.title,
    subtitle: input.subtitle,
    dateText: now.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }),
    dateISO: now.toISOString(),
    author: input.author,
    image: input.image ?? null,
    // Notícia nova começa como rascunho: só vira visível no site quando o
    // admin publicar explicitamente (pedido 13/12/2026 — salvar ≠ publicar).
    published: false,
    previewToken: generatePreviewToken(),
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
    published: created.published,
    previewToken: created.previewToken,
    createdAtMs: created.createdAtMs,
  });
  return created;
}

export async function updateCustomPost(
  id: string,
  patch: Partial<Pick<CustomPostDoc, "title" | "subtitle" | "image" | "author" | "published">>
): Promise<CustomPostDoc | null> {
  const ref = firestore.collection(COLLECTION).doc(id);
  if (!(await ref.get()).exists) return null;
  await ref.update(patch);
  return getCustomPost(id);
}

/**
 * Troca o slug de um post, gerando uma versão única (normalizada e, se
 * preciso, com sufixo -2/-3...) e gravando o slug antigo em
 * postSlugRedirects para a rota pública poder redirecionar quem ainda
 * acessar a URL antiga. Não faz nada (retorna o post como está) se o slug
 * resultante for igual ao atual.
 */
export async function changeCustomPostSlug(id: string, desiredSlug: string): Promise<CustomPostDoc | null> {
  const current = await getCustomPost(id);
  if (!current) return null;

  const nextSlug = await generateUniqueSlug(desiredSlug, id);
  if (nextSlug === current.slug) return current;

  await setSlugRedirect(current.slug, id);
  const ref = firestore.collection(COLLECTION).doc(id);
  await ref.update({ slug: nextSlug });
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
    // Posts migrados em massa do WordPress já estavam publicados lá —
    // entram publicados aqui também, para não sumirem do site.
    published: true,
    previewToken: generatePreviewToken(),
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
    published: created.published,
    previewToken: created.previewToken,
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

/**
 * Garante que um post já existente tenha um previewToken salvo (posts
 * criados antes deste campo existir não têm um gerado). Chamado sob
 * demanda pela listagem do admin, não por uma migração em lote.
 */
export async function ensurePreviewToken(post: CustomPostDoc): Promise<string> {
  if (post.previewToken) return post.previewToken;
  const token = generatePreviewToken();
  await firestore.collection(COLLECTION).doc(post.id).update({ previewToken: token });
  return token;
}

/** Resolve o redirect de um slug antigo para o post atual, se houver. Retorna `null` quando não há redirect ou o post de destino não existe mais. */
export async function resolveSlugRedirect(oldSlug: string): Promise<CustomPostDoc | null> {
  const redirect = await findSlugRedirect(oldSlug);
  if (!redirect) return null;
  return getCustomPost(redirect.postId);
}
