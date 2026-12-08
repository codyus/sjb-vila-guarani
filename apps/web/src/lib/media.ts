/**
 * URL base pública do bucket de mídia (fotos, logos) no Google Cloud
 * Storage. Bucket dedicado, só ele com acesso público (allUsers:
 * objectViewer) — nenhum outro recurso do projeto é exposto. Nunca usar
 * URLs do domínio antigo (saojoaobatistavilaguarani.com.br) aqui.
 */
export const MEDIA_BASE_URL =
  process.env.NEXT_PUBLIC_MEDIA_BASE_URL ??
  "https://storage.googleapis.com/paroquia-sbj-vila-guarani-media";

export function mediaUrl(relativePath: string): string {
  return `${MEDIA_BASE_URL}/${relativePath.replace(/^\/+/, "")}`;
}
