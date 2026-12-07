/**
 * Cliente HTTP da API própria do back-end (apps/api). Toda chamada de
 * rede do front-end passa por aqui — nenhuma URL do domínio antigo
 * (saojoaobatistavilaguarani.com.br) é usada em nenhum lugar do projeto.
 */
import type {
  HomeData,
  MenuData,
  MissaPresencialData,
  Pastoral,
  PostDetail,
  PostSummary,
} from "./types";

const API_BASE_URL =
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:4000";

async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    next: { revalidate: 60 },
  });
  if (!res.ok) {
    throw new Error(`Falha ao buscar ${path}: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function getMenu(): Promise<MenuData> {
  return apiFetch<MenuData>("/api/menu");
}

export function getHome(): Promise<HomeData> {
  return apiFetch<HomeData>("/api/home");
}

export function getMissaPresencial(): Promise<MissaPresencialData> {
  return apiFetch<MissaPresencialData>("/api/missa-presencial");
}

export function getPastorais(): Promise<Pastoral[]> {
  return apiFetch<Pastoral[]>("/api/pastorais");
}

export function getPosts(): Promise<PostSummary[]> {
  return apiFetch<PostSummary[]>("/api/posts");
}

export function getPostBySlug(slug: string): Promise<PostDetail> {
  return apiFetch<PostDetail>(`/api/posts/${slug}`);
}
