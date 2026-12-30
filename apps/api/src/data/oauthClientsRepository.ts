/**
 * Clientes OAuth registrados dinamicamente (RFC 7591 — Dynamic Client
 * Registration) para o servidor MCP autenticado. Só aceitamos clientes
 * "públicos" (sem client_secret, token_endpoint_auth_method = 'none'):
 * a segurança do fluxo vem do PKCE (code_challenge/S256), não de um
 * segredo compartilhado — é o modelo recomendado pela spec de MCP para
 * clientes como Claude.ai/ChatGPT que se registram sozinhos na hora que
 * o usuário clica "Conectar".
 */
import { randomUUID } from "crypto";
import { firestore } from "../firebaseAdmin";

const COLLECTION = "mcpOauthClients";

export interface OAuthClient {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  createdAt: string;
}

export async function registerClient(input: {
  clientName: string;
  redirectUris: string[];
}): Promise<OAuthClient> {
  const clientId = randomUUID();
  const client: OAuthClient = {
    clientId,
    clientName: input.clientName,
    redirectUris: input.redirectUris,
    createdAt: new Date().toISOString(),
  };
  await firestore.collection(COLLECTION).doc(clientId).set(client);
  return client;
}

export async function getClient(clientId: string): Promise<OAuthClient | null> {
  const doc = await firestore.collection(COLLECTION).doc(clientId).get();
  if (!doc.exists) return null;
  return doc.data() as OAuthClient;
}
