/**
 * Camada de acesso a dados: lê data/extracted.json (fonte somente leitura,
 * mantida pelo processo de scraping) e expõe tipos + getters usados pelas
 * rotas da API. Nunca escreve nesses arquivos.
 */
import fs from "fs";
import { BLOG_POSTS_JSON_PATH, EXTRACTED_JSON_PATH } from "../config";

export interface Banner {
  id: string;
  imageUrl?: string;
  order: number;
  localPath?: string;
}

export interface Carousel {
  id: string;
  title?: string;
  subtitle?: string;
  images: string[];
  localPaths?: string[];
}

export interface HorarioMissas {
  title: string;
  schedule: string[];
}

export interface HomeData {
  id: string;
  banners: Banner[];
  carousels: Carousel[];
  headings: string[];
  paragraphs: string[];
  horarioMissas: HorarioMissas;
  sourceUrl?: string;
}

export interface MissaPresencial {
  id: string;
  title: string;
  body: string;
  images: string[];
  sourceUrl?: string;
  localPaths?: string[];
}

export interface Pastoral {
  id: string;
  title: string;
  description: string;
  images: string[];
  sourceUrl?: string;
  localPaths?: string[];
}

export interface ExtractedData {
  home: HomeData;
  missaPresencial: MissaPresencial;
  pastorais: Pastoral[];
  meta: Record<string, unknown>;
}

let cache: ExtractedData | null = null;

export function loadExtractedData(): ExtractedData {
  // Pequeno cache em memória; o processo de scraping roda em paralelo e
  // pode reescrever o arquivo, então o cache é invalidado por mtime.
  const stat = fs.statSync(EXTRACTED_JSON_PATH);
  const cacheKey = stat.mtimeMs;
  if (cache && (cache as any).__mtime === cacheKey) {
    return cache;
  }
  const raw = fs.readFileSync(EXTRACTED_JSON_PATH, "utf-8");
  const parsed = JSON.parse(raw) as ExtractedData;
  (parsed as any).__mtime = cacheKey;
  cache = parsed;
  return parsed;
}

export function getHome(): HomeData {
  return loadExtractedData().home;
}

export function getMissaPresencial(): MissaPresencial {
  return loadExtractedData().missaPresencial;
}

export function getPastorais(): Pastoral[] {
  return loadExtractedData().pastorais;
}

export function getPastoralById(id: string): Pastoral | undefined {
  return getPastorais().find((p) => p.id === id);
}

export interface BlogPostImage {
  url: string;
  localPath?: string;
}

export interface BlogPost {
  id: string;
  slug: string;
  sourceUrl?: string;
  title: string;
  dateText: string;
  author?: string;
  categories?: string[];
  contentText: string;
  images: BlogPostImage[];
  featuredImage?: BlogPostImage;
}

interface BlogPostsFile {
  acontecenaParoquia: BlogPost[];
}

let blogPostsCache: BlogPostsFile | null = null;

export function loadBlogPosts(): BlogPost[] {
  // Mesmo padrão de cache por mtime do loadExtractedData: o processo de
  // scraping pode reescrever o arquivo em paralelo.
  if (!fs.existsSync(BLOG_POSTS_JSON_PATH)) {
    return [];
  }
  const stat = fs.statSync(BLOG_POSTS_JSON_PATH);
  const cacheKey = stat.mtimeMs;
  if (blogPostsCache && (blogPostsCache as any).__mtime === cacheKey) {
    return blogPostsCache.acontecenaParoquia;
  }
  const raw = fs.readFileSync(BLOG_POSTS_JSON_PATH, "utf-8");
  const parsed = JSON.parse(raw) as BlogPostsFile;
  (parsed as any).__mtime = cacheKey;
  blogPostsCache = parsed;
  return parsed.acontecenaParoquia;
}

export function getBlogPosts(): BlogPost[] {
  // Mais recentes primeiro — dateText não é ISO, então ordenamos pela
  // ordem de id decrescente (WordPress incrementa id por data de
  // publicação).
  return [...loadBlogPosts()].sort((a, b) => Number(b.id) - Number(a.id));
}

export function getBlogPostBySlug(slug: string): BlogPost | undefined {
  return loadBlogPosts().find((p) => p.slug === slug);
}
