/**
 * Access tokens do servidor MCP autenticado: JWT próprio (não é o ID
 * token do Firebase), assinado com HS256 e vida curta (20 min) — o
 * Claude/ChatGPT renova sozinho via refresh token quando expira (ver
 * oauthRefreshTokensRepository.ts). Carrega exatamente os mesmos
 * campos que middleware/auth.ts já resolve pro resto da API
 * (uid/email/role), então as tools MCP reusam as mesmas checagens de
 * permissão que as rotas REST.
 */
import jwt from "jsonwebtoken";
import { MCP_OAUTH_JWT_SECRET, API_PUBLIC_URL } from "../config";
import type { AdminRole } from "../middleware/auth";

const ACCESS_TOKEN_TTL_SECONDS = 20 * 60;
const ISSUER = API_PUBLIC_URL;
const AUDIENCE = "mcp";

export interface McpAccessTokenPayload {
  sub: string; // uid
  email: string;
  role: AdminRole;
  client_id: string;
}

export function signAccessToken(payload: McpAccessTokenPayload): { token: string; expiresIn: number } {
  const token = jwt.sign(payload, MCP_OAUTH_JWT_SECRET, {
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
  return { token, expiresIn: ACCESS_TOKEN_TTL_SECONDS };
}

export function verifyAccessToken(token: string): McpAccessTokenPayload {
  const decoded = jwt.verify(token, MCP_OAUTH_JWT_SECRET, { issuer: ISSUER, audience: AUDIENCE });
  if (typeof decoded === "string") throw new Error("Token malformado");
  return decoded as unknown as McpAccessTokenPayload;
}
