/**
 * Cliente HTTP da API própria do back-end (apps/api). Toda chamada de
 * rede do front-end passa por aqui — nenhuma URL do domínio antigo
 * (saojoaobatistavilaguarani.com.br) é usada em nenhum lugar do projeto.
 */
import { notFound } from "next/navigation";
import { fixLegacyVideoPlaylists } from "./fixLegacyVideoPlaylists";
import type {
  HomeData,
  MenuData,
  MissaPresencialData,
  Pastoral,
  PostDetail,
  PostRedirect,
  PostSummary,
  Sacramento,
} from "./types";

const API_BASE_URL =
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:4000";

/** Erro de uma chamada à API própria que não é 404 (tratado por error.tsx). */
export class ApiError extends Error {
  constructor(public status: number, path: string) {
    super(`Falha ao buscar ${path}: ${status}`);
    this.name = "ApiError";
  }
}

async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    // 404 não é um "erro" de verdade: é o conteúdo que não existe.
    // notFound() troca o conteúdo pela página not-found.tsx mantendo
    // o status HTTP 404 na mesma URL (não é um redirect).
    if (res.status === 404) {
      notFound();
    }
    // Qualquer outro 4xx/5xx (API fora do ar, erro inesperado etc.)
    // sobe para o error.tsx mais próximo, que o Next.js responde com
    // status HTTP 500 — mantendo a resposta HTTP do erro, só troca o
    // conteúdo visual.
    throw new ApiError(res.status, path);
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

export function getSacramentos(): Promise<Sacramento[]> {
  return apiFetch<Sacramento[]>("/api/sacramentos");
}

export function getPosts(): Promise<PostSummary[]> {
  return apiFetch<PostSummary[]>("/api/posts");
}

export async function getPostBySlug(slug: string, previewToken?: string): Promise<PostDetail | PostRedirect> {
  const query = previewToken ? `?preview=${encodeURIComponent(previewToken)}` : "";
  const post = await apiFetch<PostDetail | PostRedirect>(`/api/posts/${slug}${query}`);
  if ("redirect" in post) {
    return post;
  }
  // Conteúdo legado do WordPress injeta a URL do vídeo via JS (wp-playlist-script),
  // que nunca roda com dangerouslySetInnerHTML — normaliza para <source> real.
  return { ...post, contentHtml: fixLegacyVideoPlaylists(post.contentHtml) };
}
