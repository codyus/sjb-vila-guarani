/**
 * Clientes OAuth registrados dinamicamente (RFC 7591 — Dynamic Client
 * Registration) para o servidor MCP autenticado. Só aceitamos clientes
 * "públicos" (sem client_secret, token_endpoint_auth_method = 'none'):
 * a segurança do fluxo vem do PKCE (code_challenge/S256), não de um
 * segredo compartilhado — é o modelo recomendado pela spec de MCP para
 * clientes como Claude.ai/ChatGPT que se registram sozinhos na hora que
 * o usuário clica "Conectar".
 *
 * Todo client registrado com QUALQUER redirect_uri fora da allowlist de
 * domínios conhecidos (config/knownOAuthHosts.ts) nasce com
 * status="pending": não consegue completar o fluxo de autorização até
 * um superadmin aprovar (routes/oauth.ts bloqueia em
 * /api/oauth/authorize/complete). Isso fecha o vetor de phishing de um
 * site malicioso se passando por "ChatGPT"/"Claude" na tela de
 * consentimento.
 */
import { randomUUID } from "crypto";
import { firestore } from "../firebaseAdmin";
import { isKnownRedirectUri } from "../config/knownOAuthHosts";

const COLLECTION = "mcpOauthClients";

export type OAuthClientStatus = "approved" | "pending";

export interface OAuthClient {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  createdAt: string;
  status: OAuthClientStatus;
  approvedBy?: string;
  approvedAt?: string;
}

export async function registerClient(input: {
  clientName: string;
  redirectUris: string[];
}): Promise<OAuthClient> {
  const clientId = randomUUID();
  const status: OAuthClientStatus = input.redirectUris.every(isKnownRedirectUri) ? "approved" : "pending";
  const client: OAuthClient = {
    clientId,
    clientName: input.clientName,
    redirectUris: input.redirectUris,
    createdAt: new Date().toISOString(),
    status,
  };
  await firestore.collection(COLLECTION).doc(clientId).set(client);
  return client;
}

export async function getClient(clientId: string): Promise<OAuthClient | null> {
  const doc = await firestore.collection(COLLECTION).doc(clientId).get();
  if (!doc.exists) return null;
  return doc.data() as OAuthClient;
}

export async function listClients(): Promise<OAuthClient[]> {
  const snap = await firestore.collection(COLLECTION).orderBy("createdAt", "desc").get();
  return snap.docs.map((doc) => doc.data() as OAuthClient);
}

export async function setClientStatus(
  clientId: string,
  status: OAuthClientStatus,
  approvedBy: string
): Promise<OAuthClient | null> {
  const ref = firestore.collection(COLLECTION).doc(clientId);
  const doc = await ref.get();
  if (!doc.exists) return null;
  const patch =
    status === "approved"
      ? { status, approvedBy, approvedAt: new Date().toISOString() }
      : { status, approvedBy, approvedAt: new Date().toISOString() };
  await ref.update(patch);
  return { ...(doc.data() as OAuthClient), ...patch };
}
