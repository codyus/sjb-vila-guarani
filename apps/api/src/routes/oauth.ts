/**
 * Servidor OAuth 2.1 (com PKCE obrigatório) que autentica o acesso ao
 * servidor MCP administrativo (/mcp/admin) — pensado pra conectar o
 * Claude/ChatGPT ao admin do site com o usuário realmente logado
 * (Firebase Auth), não uma conta de serviço genérica.
 *
 * Fluxo (Authorization Code + PKCE, RFC 6749 + RFC 7636):
 *  1. Cliente MCP (Claude/ChatGPT) descobre este servidor via
 *     /.well-known/oauth-authorization-server (routes/oauthDiscovery.ts).
 *  2. Cliente se autorregistra via POST /oauth/register (RFC 7591) —
 *     só aceitamos clientes "públicos" (sem secret), a segurança vem
 *     do PKCE.
 *  3. Cliente abre o navegador em GET /oauth/authorize?... — essa URL
 *     é servida pelo apps/web (tela de consentimento reaproveitando o
 *     login admin já existente). Depois que o usuário autoriza, o
 *     apps/web chama POST /api/oauth/authorize/complete AQUI (com o
 *     ID token do Firebase do usuário logado) pra emitir o code.
 *  4. Cliente troca o code por tokens em POST /oauth/token
 *     (grant_type=authorization_code), ou renova com
 *     grant_type=refresh_token.
 *  5. Tokens podem ser revogados em POST /oauth/revoke.
 */
import { createHash, randomBytes } from "crypto";
import cors from "cors";
import { Router } from "express";
import { WEB_ORIGIN } from "../config";
import { requireAuth } from "../middleware/auth";
import { oauthLimiter } from "../middleware/rateLimit";
import { getClient, registerClient } from "../data/oauthClientsRepository";
import { redeemAuthCode, saveAuthCode } from "../data/oauthCodesRepository";
import { createRefreshToken, revokeFamily, rotateRefreshToken } from "../data/oauthRefreshTokensRepository";
import { signAccessToken } from "../services/mcpAccessToken";

const router = Router();

// Limite de tentativas em todo o router: registro de client, emissão/troca
// de code, refresh e revogação de token — tudo aqui é alvo de brute-force
// ou spam de registro se não tiver limite.
router.use(oauthLimiter);

function base64url(input: Buffer): string {
  return input.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function verifyPkce(verifier: string, challenge: string): boolean {
  const computed = base64url(createHash("sha256").update(verifier).digest());
  return computed === challenge;
}

/**
 * RFC 7591 — Dynamic Client Registration. Sem autenticação: é assim
 * que Claude.ai/ChatGPT se autorregistram sozinhos na primeira vez que
 * o usuário clica "Conectar". Só aceitamos client público (PKCE).
 */
router.post("/oauth/register", async (req, res) => {
  const clientName = typeof req.body?.client_name === "string" ? req.body.client_name.trim() : "";
  const redirectUris = Array.isArray(req.body?.redirect_uris) ? req.body.redirect_uris.filter((u: unknown) => typeof u === "string") : [];
  const authMethod = req.body?.token_endpoint_auth_method ?? "none";

  if (!clientName || redirectUris.length === 0) {
    res.status(400).json({ error: "invalid_client_metadata", error_description: "client_name e redirect_uris são obrigatórios" });
    return;
  }
  if (authMethod !== "none") {
    res.status(400).json({
      error: "invalid_client_metadata",
      error_description: "Este servidor só aceita clientes públicos (token_endpoint_auth_method=none, com PKCE).",
    });
    return;
  }
  if (!redirectUris.every((u: string) => u.startsWith("https://") || u.startsWith("http://localhost"))) {
    res.status(400).json({ error: "invalid_redirect_uri" });
    return;
  }

  const client = await registerClient({ clientName, redirectUris });
  res.status(201).json({
    client_id: client.clientId,
    client_name: client.clientName,
    redirect_uris: client.redirectUris,
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  });
});

/**
 * Chamado pela tela de consentimento (apps/web, /oauth/authorize) DEPOIS
 * que o usuário (já logado no admin) clica "Autorizar". Exige o ID
 * token do Firebase (Authorization: Bearer ...) — é o que garante que
 * o code emitido representa o usuário real, não um admin qualquer.
 */
router.post("/api/oauth/authorize/complete", cors({ origin: WEB_ORIGIN }), requireAuth, async (req, res) => {
  const { client_id, redirect_uri, code_challenge, code_challenge_method } = req.body ?? {};

  if (code_challenge_method !== "S256" || typeof code_challenge !== "string" || !code_challenge) {
    res.status(400).json({ error: "invalid_request", error_description: "code_challenge_method deve ser S256" });
    return;
  }
  if (typeof client_id !== "string" || typeof redirect_uri !== "string") {
    res.status(400).json({ error: "invalid_request" });
    return;
  }

  const client = await getClient(client_id);
  if (!client) {
    res.status(400).json({ error: "invalid_client" });
    return;
  }
  if (!client.redirectUris.includes(redirect_uri)) {
    res.status(400).json({ error: "invalid_request", error_description: "redirect_uri não registrada para este client" });
    return;
  }
  if (client.status !== "approved") {
    res.status(403).json({
      error: "access_denied",
      error_description:
        `O client "${client.clientName}" ainda não foi aprovado por um superadmin. ` +
        "Peça pra um superadmin aprovar (tool MCP 'listar_clientes_mcp_pendentes' / 'aprovar_cliente_mcp') antes de autorizar.",
    });
    return;
  }
  if (!req.user?.isAdmin || !req.user.role) {
    res.status(403).json({ error: "access_denied", error_description: "Conta sem acesso administrativo" });
    return;
  }

  const code = randomBytes(32).toString("hex");
  await saveAuthCode({
    code,
    clientId: client_id,
    redirectUri: redirect_uri,
    codeChallenge: code_challenge,
    uid: req.user.uid,
    email: req.user.email,
    role: req.user.role,
  });

  res.json({ code });
});

/** RFC 6749 §4.1.3 / §6 + RFC 7636. Sem autenticação Firebase: é o cliente MCP trocando code/refresh_token por access token. */
router.post("/oauth/token", async (req, res) => {
  const grantType = req.body?.grant_type;

  if (grantType === "authorization_code") {
    const { code, redirect_uri, client_id, code_verifier } = req.body ?? {};
    if (
      typeof code !== "string" ||
      typeof redirect_uri !== "string" ||
      typeof client_id !== "string" ||
      typeof code_verifier !== "string"
    ) {
      res.status(400).json({ error: "invalid_request" });
      return;
    }

    const record = await redeemAuthCode(code, (codeChallenge) => verifyPkce(code_verifier, codeChallenge));
    if (!record) {
      res.status(400).json({ error: "invalid_grant", error_description: "code inválido, expirado, já usado ou code_verifier não confere" });
      return;
    }
    if (record.clientId !== client_id || record.redirectUri !== redirect_uri) {
      res.status(400).json({ error: "invalid_grant" });
      return;
    }

    const client = await getClient(client_id);
    const { token: accessToken, expiresIn } = signAccessToken({
      sub: record.uid,
      email: record.email,
      role: record.role,
      client_id,
    });
    const { token: refreshToken } = await createRefreshToken({
      clientId: client_id,
      clientName: client?.clientName ?? client_id,
      uid: record.uid,
      email: record.email,
      role: record.role,
    });

    res.json({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresIn,
      refresh_token: refreshToken,
      scope: "mcp",
    });
    return;
  }

  if (grantType === "refresh_token") {
    const { refresh_token } = req.body ?? {};
    if (typeof refresh_token !== "string") {
      res.status(400).json({ error: "invalid_request" });
      return;
    }

    const record = await rotateRefreshToken(refresh_token);
    if (!record) {
      res.status(400).json({ error: "invalid_grant", error_description: "refresh_token inválido, expirado ou revogado" });
      return;
    }

    const { token: accessToken, expiresIn } = signAccessToken({
      sub: record.uid,
      email: record.email,
      role: record.role,
      client_id: record.clientId,
    });
    const { token: newRefreshToken } = await createRefreshToken({
      familyId: record.familyId,
      clientId: record.clientId,
      clientName: record.clientName,
      uid: record.uid,
      email: record.email,
      role: record.role,
    });

    res.json({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: expiresIn,
      refresh_token: newRefreshToken,
      scope: "mcp",
    });
    return;
  }

  res.status(400).json({ error: "unsupported_grant_type" });
});

/** RFC 7009 — revogação explícita (ex.: usuário clica "Desconectar" na tela de Conexões MCP já cobre isso via revokeFamily direto). */
router.post("/oauth/revoke", async (req, res) => {
  const { token } = req.body ?? {};
  if (typeof token !== "string") {
    res.status(400).json({ error: "invalid_request" });
    return;
  }
  const record = await rotateRefreshToken(token);
  if (record) await revokeFamily(record.familyId);
  res.status(200).json({ ok: true });
});

export default router;
