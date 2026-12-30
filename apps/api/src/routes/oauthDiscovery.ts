/**
 * Metadados de descoberta OAuth exigidos pela spec de autorização do
 * MCP (baseada em RFC 8414 + RFC 9728), pra Claude/ChatGPT acharem
 * sozinhos onde registrar o client e trocar tokens, sem configuração
 * manual nossa em cada cliente.
 */
import { Router } from "express";
import { API_PUBLIC_URL, OAUTH_CONSENT_UI_ORIGIN } from "../config";

const router = Router();

router.get("/.well-known/oauth-authorization-server", (_req, res) => {
  res.json({
    issuer: API_PUBLIC_URL,
    authorization_endpoint: `${OAUTH_CONSENT_UI_ORIGIN}/oauth/authorize`,
    token_endpoint: `${API_PUBLIC_URL}/oauth/token`,
    registration_endpoint: `${API_PUBLIC_URL}/oauth/register`,
    revocation_endpoint: `${API_PUBLIC_URL}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["mcp"],
  });
});

/** RFC 9728 — aponta o recurso protegido (/mcp/admin) pro servidor de autorização acima. */
router.get("/.well-known/oauth-protected-resource", (_req, res) => {
  res.json({
    resource: `${API_PUBLIC_URL}/mcp/admin`,
    authorization_servers: [API_PUBLIC_URL],
    scopes_supported: ["mcp"],
    bearer_methods_supported: ["header"],
  });
});

export default router;
