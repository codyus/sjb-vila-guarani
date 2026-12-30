/**
 * Caminhos e configuração de ambiente do back-end.
 * O repositório inteiro (incluindo data/) é a raiz do monorepo, duas pastas
 * acima de apps/api/src.
 */
import path from "path";

export const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
export const DATA_DIR = path.join(REPO_ROOT, "data");
export const EXTRACTED_JSON_PATH = path.join(DATA_DIR, "extracted.json");
export const BLOG_POSTS_JSON_PATH = path.join(DATA_DIR, "blog_posts.json");

export const PORT = Number(process.env.API_PORT ?? 4000);
export const API_PUBLIC_URL =
  process.env.API_PUBLIC_URL ?? `http://localhost:${PORT}`;
export const WEB_ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000";

// Mídia (fotos, logos) não fica mais no disco/container da API: é servida
// direto de um bucket público no Google Cloud Storage (bucket dedicado,
// só ele com allUsers:objectViewer — nenhum outro recurso do projeto é
// público). Isso elimina 424MB do contexto de build do Docker.
export const MEDIA_BASE_URL =
  process.env.MEDIA_BASE_URL ??
  "https://storage.googleapis.com/paroquia-sbj-vila-guarani-media";

// Servidor OAuth 2.1 (MCP autenticado — ver routes/oauth.ts). Em produção
// DEVE vir do Infisical/Secret Manager; o fallback abaixo só serve pra
// dev local e testes, nunca pra deploy real.
export const MCP_OAUTH_JWT_SECRET =
  process.env.MCP_OAUTH_JWT_SECRET ?? "dev-only-insecure-secret-nao-usar-em-producao";

// Origem pública onde fica a tela de login/consentimento (/oauth/authorize),
// servida pelo apps/web — distinta de WEB_ORIGIN só por clareza semântica
// (hoje é o mesmo valor).
export const OAUTH_CONSENT_UI_ORIGIN = process.env.OAUTH_CONSENT_UI_ORIGIN ?? WEB_ORIGIN;
