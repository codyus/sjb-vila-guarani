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
}

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

export async function fetchPosts(token: string): Promise<AdminPost[]> {
  const response = await fetch(`${API_URL}/api/admin/posts`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Falha ao carregar notícias");
  return (await response.json()) as AdminPost[];
}
