export interface AdminPost {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  summary: string | null;
  dateText: string;
  dateISO: string | null;
  image: string | null;
  relatedIds: string[];
  contentHtml: string;
  hidden: boolean;
  /** Epoch ms de quando foi movido para a lixeira, ou null se não está lá. */
  deletedAtMs: number | null;
  /** `false` = rascunho (só visível via link de prévia); posts legados são sempre `true`. */
  published: boolean;
  /** Token do link de prévia pública (`?preview=<token>`); `null` em posts legados, que não têm prévia. */
  previewToken: string | null;
  /** `updatedAt` do documento de metadados (postMeta) — usado como expectedUpdatedAt no PATCH /posts/:id. */
  metaUpdatedAt: string | null;
  /** `updatedAt` do documento de conteúdo (postContent) — usado como expectedUpdatedAt no PATCH /posts/:id/content. */
  contentUpdatedAt: string | null;
}

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export async function fetchPosts(token: string): Promise<AdminPost[]> {
  const response = await fetch(`${API_URL}/api/admin/posts`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Falha ao carregar notícias");
  return (await response.json()) as AdminPost[];
}
