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
import { MEDIA_BASE_URL } from "../config";

const BUCKET_NAME = process.env.MEDIA_BUCKET_NAME ?? "paroquia-sbj-vila-guarani-media";

const storage = new Storage({
  projectId: process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
});

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function isAllowedImageMimeType(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.has(mimeType);
}

/**
 * Faz upload do buffer para `<entityPrefix>/<uuid><extensão>` no
 * bucket público de mídia e devolve a URL pública final.
 */
export async function uploadAdminImage(params: {
  entityPrefix: string;
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}): Promise<{ url: string; objectPath: string }> {
  const extension = path.extname(params.originalName) || defaultExtensionFor(params.mimeType);
  const objectPath = `${params.entityPrefix}/${randomUUID()}${extension}`;

  const bucket = storage.bucket(BUCKET_NAME);
  const file = bucket.file(objectPath);
  await file.save(params.buffer, {
    contentType: params.mimeType,
    metadata: { cacheControl: "public, max-age=31536000, immutable" },
  });

  return { url: `${MEDIA_BASE_URL}/${objectPath}`, objectPath };
}

function defaultExtensionFor(mimeType: string): string {
  switch (mimeType) {
    case "image/png":
      return ".png";
    case "image/webp":
      return ".webp";
    case "image/gif":
      return ".gif";
    default:
      return ".jpg";
  }
}
