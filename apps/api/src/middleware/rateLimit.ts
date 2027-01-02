/**
 * Rate limiting pros endpoints sensíveis do OAuth/MCP administrativo.
 * `trust proxy` já está ligado em index.ts, então o IP do cliente real
 * (não o do Cloud Run/load balancer) é o que conta aqui.
 */
import rateLimit from "express-rate-limit";

/**
 * /oauth/register, /oauth/token, /oauth/revoke, /api/oauth/authorize/complete.
 * Limite generoso o bastante pra uso normal (conectar um client, renovar
 * token a cada ~20min), mas barra brute-force/spam de registro de client.
 */
export const oauthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "rate_limited", error_description: "Muitas tentativas. Tente novamente em alguns minutos." },
});

/** /mcp/admin — uso normal de um agente de IA gera várias chamadas por minuto. */
export const mcpAdminLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { jsonrpc: "2.0", error: { code: -32000, message: "Rate limited." }, id: null },
});
