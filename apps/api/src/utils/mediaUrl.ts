/**
 * Converte um localPath relativo ao repo (ex: "data/media/home/x.jpeg")
 * em uma URL absoluta servida pelo próprio back-end (ex:
 * "http://localhost:4000/media/home/x.jpeg"). Nunca retorna URLs do
 * domínio antigo (saojoaobatistavilaguarani.com.br) — mesmo que a URL
 * remota original esteja presente no JSON fonte, ela é ignorada aqui.
 */
import { API_PUBLIC_URL } from "../config";

const MEDIA_PREFIX = "data/media/";

export function toMediaUrl(localPath: string | undefined | null): string | null {
  if (!localPath) return null;
  const normalized = localPath.replace(/\\/g, "/");
  const idx = normalized.indexOf(MEDIA_PREFIX);
  if (idx === -1) return null;
  const relative = normalized.slice(idx + MEDIA_PREFIX.length);
  return `${API_PUBLIC_URL}/media/${relative}`;
}

export function toMediaUrls(localPaths: string[] | undefined | null): string[] {
  if (!localPaths) return [];
  return localPaths
    .map((p) => toMediaUrl(p))
    .filter((u): u is string => Boolean(u));
}
