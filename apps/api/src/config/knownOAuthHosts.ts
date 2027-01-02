/**
 * Allowlist de domínios de callback OAuth já confirmados e documentados
 * pelos próprios fabricantes dos clients MCP mais comuns. Um client que
 * se autorregistra (DCR) com QUALQUER redirect_uri https é "aprovado"
 * na hora só se TODAS as suas redirect_uris batem aqui — senão fica
 * "pending" até um superadmin aprovar manualmente (evita phishing: sem
 * isso, qualquer site podia se registrar se passando por "ChatGPT" ou
 * "Claude" e um admin distraído podia autorizar sem reparar no domínio
 * real do redirect_uri).
 *
 * host = hostname exato; pathPrefix (opcional) restringe ainda mais o
 * caminho, quando o fabricante documenta um prefixo fixo.
 *
 * Fontes (verificadas em 02/01/2027):
 *  - Claude: https://claude.com/docs/connectors/building/authentication
 *  - ChatGPT: https://developers.openai.com/siwc/chatgpt-plugin
 *  - Grok: https://grok.com/oauth/mcp-client.json (client metadata público)
 *  - Muse (Meta): redirect_uri fixo https://agent.meta.ai/api/hatch/oauth/callback,
 *    documentado em https://developers.facebook.com/documentation/mcp/connect-an-mcp-client
 *
 * NÃO incluídos de propósito (sem fonte oficial confiável pra consumer
 * Gemini app, nem callback documentado do Instinct) — esses ficam
 * "pending" até aprovação manual mesmo sendo legítimos.
 */
export interface KnownOAuthHost {
  host: string;
  pathPrefix?: string;
  label: string;
}

export const KNOWN_OAUTH_HOSTS: KnownOAuthHost[] = [
  { host: "claude.ai", pathPrefix: "/api/mcp/auth_callback", label: "Claude" },
  { host: "claude.com", pathPrefix: "/api/mcp/auth_callback", label: "Claude" },
  { host: "chatgpt.com", pathPrefix: "/connector", label: "ChatGPT" },
  { host: "grok.com", pathPrefix: "/connectors-oauth-exchange-code/", label: "Grok" },
  { host: "console.x.ai", pathPrefix: "/connectors-oauth-exchange-code/", label: "Grok" },
  { host: "agent.meta.ai", pathPrefix: "/api/hatch/oauth/callback", label: "Muse" },
];

export function isKnownRedirectUri(rawUri: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUri);
  } catch {
    return false;
  }
  return KNOWN_OAUTH_HOSTS.some(
    (known) => url.hostname === known.host && (!known.pathPrefix || url.pathname.startsWith(known.pathPrefix))
  );
}
