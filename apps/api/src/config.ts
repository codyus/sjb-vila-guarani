/**
 * Caminhos e configuração de ambiente do back-end.
 * O repositório inteiro (incluindo data/) é a raiz do monorepo, duas pastas
 * acima de apps/api/src.
 */
import path from "path";

export const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
export const DATA_DIR = path.join(REPO_ROOT, "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const EXTRACTED_JSON_PATH = path.join(DATA_DIR, "extracted.json");
export const BLOG_POSTS_JSON_PATH = path.join(DATA_DIR, "blog_posts.json");

export const PORT = Number(process.env.API_PORT ?? 4000);
export const API_PUBLIC_URL =
  process.env.API_PUBLIC_URL ?? `http://localhost:${PORT}`;
export const WEB_ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000";
