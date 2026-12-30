/**
 * Middleware de autenticação para o servidor MCP autenticado
 * (/mcp/admin): valida o access token emitido pelo NOSSO servidor
 * OAuth (routes/oauth.ts), não o ID token do Firebase. Monta
 * `req.user` no mesmo formato que middleware/auth.ts usa, para as
 * tools administrativas reaproveitarem as mesmas checagens de
 * permissão (isAdmin/isSuperAdmin) das rotas REST.
 *
 * Em caso de token ausente/inválido, responde conforme a spec de
 * autorização do MCP: 401 com header WWW-Authenticate apontando pro
 * resource metadata, para o cliente (Claude/ChatGPT) saber iniciar o
 * fluxo OAuth sozinho.
 */
import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../services/mcpAccessToken";
import { API_PUBLIC_URL } from "../config";
import { getClientIp, type AuthenticatedUser } from "./auth";

const RESOURCE_METADATA_URL = `${API_PUBLIC_URL}/.well-known/oauth-protected-resource`;

export function requireMcpAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res
      .status(401)
      .set("WWW-Authenticate", `Bearer resource_metadata="${RESOURCE_METADATA_URL}"`)
      .json({ error: "Token de acesso MCP ausente" });
    return;
  }

  try {
    const payload = verifyAccessToken(header.slice("Bearer ".length));
    const user: AuthenticatedUser = {
      uid: payload.sub,
      email: payload.email,
      role: payload.role,
      isAdmin: payload.role === "admin" || payload.role === "superadmin",
      isSuperAdmin: payload.role === "superadmin",
      ip: getClientIp(req),
    };
    req.user = user;
    next();
  } catch (error) {
    console.error("[mcp-auth] Token de acesso MCP inválido ou expirado:", error);
    res
      .status(401)
      .set("WWW-Authenticate", `Bearer resource_metadata="${RESOURCE_METADATA_URL}", error="invalid_token"`)
      .json({ error: "Token de acesso MCP inválido ou expirado" });
  }
}
