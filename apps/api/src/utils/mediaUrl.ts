/**
 * Converte um localPath relativo ao repo (ex: "data/media/home/x.jpeg")
 * em uma URL pública do bucket GCS dedicado a mídia (ex:
 * "https://storage.googleapis.com/paroquia-sbj-vila-guarani-media/home/x.jpeg").
 * Nunca retorna URLs do domínio antigo (saojoaobatistavilaguarani.com.br) —
 * mesmo que a URL remota original esteja presente no JSON fonte, ela é
 * ignorada aqui.
 */
import { MEDIA_BASE_URL } from "../config";

const MEDIA_PREFIX = "data/media/";

export function toMediaUrl(localPath: string | undefined | null): string | null {
  if (!localPath) return null;
  const normalized = localPath.replace(/\\/g, "/");
  const idx = normalized.indexOf(MEDIA_PREFIX);
  if (idx === -1) return null;
  const relative = normalized.slice(idx + MEDIA_PREFIX.length);
  return `${MEDIA_BASE_URL}/${relative}`;
}

export function toMediaUrls(localPaths: string[] | undefined | null): string[] {
  if (!localPaths) return [];
  return localPaths
    .map((p) => toMediaUrl(p))
    .filter((u): u is string => Boolean(u));
}

/**
 * Resolve uma URL antiga do scraping para o objeto equivalente no bucket
 * novo. Alguns ambientes ainda têm posts sem localPath persistido; nesses
 * casos usamos somente o nome do arquivo, sem expor o domínio antigo.
 */
export function toMediaUrlFromSourceUrl(
  sourceUrl: string | undefined | null,
  folder: string,
): string | null {
  if (!sourceUrl) return null;
  try {
    const pathname = new URL(sourceUrl).pathname;
    const filename = pathname.split("/").filter(Boolean).at(-1);
    if (!filename) return null;
    return `${MEDIA_BASE_URL}/${folder}/${encodeURIComponent(filename)}`;
  } catch {
    return null;
  }
}
