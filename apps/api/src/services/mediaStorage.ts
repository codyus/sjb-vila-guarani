/**
 * Upload de imagens enviadas pelo admin para o bucket público de
 * mídia (gs://paroquia-sbj-vila-guarani-media), o mesmo já usado
 * para as imagens estáticas do site (ver utils/mediaUrl.ts). Cada
 * upload fica sob um prefixo por entidade (ex: carrosseis/<uuid>.jpg)
 * para não colidir com os arquivos extraídos do site antigo.
 */
import { Storage } from "@google-cloud/storage";
import { randomUUID } from "crypto";
import path from "path";
import sharp from "sharp";
import { MEDIA_BASE_URL } from "../config";

const BUCKET_NAME = process.env.MEDIA_BUCKET_NAME ?? "paroquia-sbj-vila-guarani-media";

const storage = new Storage({
  projectId: process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
});

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/** Largura máxima (em px) da versão "mini", usada em thumbnails/listagens/carrosséis. */
const MINI_MAX_WIDTH = 480;

export function isAllowedImageMimeType(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.has(mimeType);
}

/**
 * Faz upload da imagem enviada pelo admin, convertendo-a para WebP e
 * gerando sempre duas versões:
 *  - full: mesma resolução do original enviado, só convertida para WebP
 *    (ganho de compressão sem perda perceptível de qualidade/tamanho).
 *  - mini: redimensionada (mantendo aspect ratio, largura máxima de
 *    `MINI_MAX_WIDTH`px) para uso em thumbnails/listagens/carrosséis,
 *    onde a resolução full é desnecessária e só pesa na página.
 *
 * Decisão do cliente: gerar as duas versões sempre (e não só "quando
 * fizer sentido"), pois o custo extra de processamento (sharp é rápido)
 * e de armazenamento (um arquivo pequeno a mais) é desprezível frente
 * à simplicidade de sempre poder contar com um `miniUrl`.
 *
 * Exceção: GIFs são mantidos como estão (upload do arquivo original,
 * sem conversão nem geração de mini), para não perder a animação —
 * converter para WebP exigiria reconstruir a animação quadro a quadro,
 * o que não vale o esforço para o caso de uso atual do admin.
 */
export async function uploadAdminImage(params: {
  entityPrefix: string;
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}): Promise<{ url: string; miniUrl: string; objectPath: string }> {
  const bucket = storage.bucket(BUCKET_NAME);

  if (params.mimeType === "image/gif") {
    const extension = path.extname(params.originalName) || ".gif";
    const objectPath = `${params.entityPrefix}/${randomUUID()}${extension}`;
    await bucket.file(objectPath).save(params.buffer, {
      contentType: params.mimeType,
      metadata: { cacheControl: "public, max-age=31536000, immutable" },
    });

    const url = `${MEDIA_BASE_URL}/${objectPath}`;
    // Sem versão mini para GIF: devolve a mesma URL para não deixar o
    // campo vazio e manter os consumidores que já leem `miniUrl` felizes.
    return { url, miniUrl: url, objectPath };
  }

  const uuid = randomUUID();
  const fullObjectPath = `${params.entityPrefix}/${uuid}.webp`;
  const miniObjectPath = `${params.entityPrefix}/${uuid}-mini.webp`;

  const [fullBuffer, miniBuffer] = await Promise.all([
    sharp(params.buffer).webp({ quality: 82 }).toBuffer(),
    sharp(params.buffer)
      .resize({ width: MINI_MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer(),
  ]);

  const cacheControl = { cacheControl: "public, max-age=31536000, immutable" };
  await Promise.all([
    bucket.file(fullObjectPath).save(fullBuffer, { contentType: "image/webp", metadata: cacheControl }),
    bucket.file(miniObjectPath).save(miniBuffer, { contentType: "image/webp", metadata: cacheControl }),
  ]);

  return {
    url: `${MEDIA_BASE_URL}/${fullObjectPath}`,
    miniUrl: `${MEDIA_BASE_URL}/${miniObjectPath}`,
    objectPath: fullObjectPath,
  };
}

/**
 * Upload de um arquivo binário SEM nenhuma conversão (usado para vídeos e
 * PDFs migrados do domínio legado, onde não faz sentido reprocessar como
 * fizemos com imagens via `sharp`). Mantém o nome original sanitizado para
 * facilitar auditoria/depuração, sob o prefixo `posts/legacy-media/`.
 */
export async function uploadRawMediaFile(params: {
  buffer: Buffer;
  contentType: string;
  originalFileName: string;
}): Promise<{ url: string; objectPath: string }> {
  const bucket = storage.bucket(BUCKET_NAME);
  const safeName = params.originalFileName
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  const objectPath = `posts/legacy-media/${safeName}`;

  await bucket.file(objectPath).save(params.buffer, {
    contentType: params.contentType,
    metadata: { cacheControl: "public, max-age=31536000, immutable" },
  });

  return { url: `${MEDIA_BASE_URL}/${objectPath}`, objectPath };
}

/**
 * Apaga um arquivo do bucket a partir da URL pública salva no
 * Firestore/postContent (ex: `${MEDIA_BASE_URL}/posts/<uuid>.webp`).
 * Usada só pelo job de limpeza da lixeira (scripts/cleanup_trashed_posts.ts)
 * ao excluir definitivamente um post — nunca por fluxos normais do admin.
 *
 * Também tenta apagar a variante "-mini" correspondente (convenção de
 * uploadAdminImage), e silenciosamente ignora arquivos que já não existem
 * (idempotente, seguro de rodar de novo se o job falhar no meio).
 */
export async function deleteMediaByUrl(url: string): Promise<void> {
  if (!url.startsWith(`${MEDIA_BASE_URL}/`)) return; // não é um upload nosso (ex: asset estático), nada a fazer
  const objectPath = url.slice(`${MEDIA_BASE_URL}/`.length);
  const bucket = storage.bucket(BUCKET_NAME);

  const candidates = [objectPath];
  if (objectPath.endsWith(".webp") && !objectPath.endsWith("-mini.webp")) {
    candidates.push(objectPath.replace(/\.webp$/, "-mini.webp"));
  }

  await Promise.all(
    candidates.map(async (path) => {
      try {
        await bucket.file(path).delete();
      } catch (err) {
        const code = (err as { code?: number })?.code;
        if (code !== 404) throw err; // 404 = já não existia, ok ignorar
      }
    })
  );
}
