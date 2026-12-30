/**
 * Authorization codes do fluxo OAuth 2.1 + PKCE (RFC 7636) do servidor
 * MCP autenticado. Guardamos só o hash do code (nunca o valor em
 * texto puro) — mesmo princípio de token de reset de senha já usado
 * no projeto. Cada code vale uma única vez e expira em 60s (tempo de
 * sobra pro redirect acontecer, curto o bastante pra não valer a pena
 * atacar).
 */
import { createHash } from "crypto";
import { firestore } from "../firebaseAdmin";

const COLLECTION = "mcpOauthCodes";
const TTL_MS = 60_000;

export interface OAuthCodeRecord {
  codeHash: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  uid: string;
  email: string;
  role: "admin" | "superadmin";
  used: boolean;
  createdAt: string;
  expiresAt: string;
}

export function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export async function saveAuthCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  uid: string;
  email: string;
  role: "admin" | "superadmin";
}): Promise<void> {
  const now = Date.now();
  const record: OAuthCodeRecord = {
    codeHash: hashCode(input.code),
    clientId: input.clientId,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    uid: input.uid,
    email: input.email,
    role: input.role,
    used: false,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + TTL_MS).toISOString(),
  };
  await firestore.collection(COLLECTION).doc(record.codeHash).set(record);
}

/**
 * Resgata o code de forma atômica: só marca como usado (consumindo-o
 * de vez) se `verifyPkce` validar o code_verifier contra o
 * code_challenge guardado. Uma tentativa com verifier ERRADO não
 * consome o code — assim o cliente pode tentar de novo com o
 * verifier certo (o code só morre por uso correto ou por expirar).
 */
export async function redeemAuthCode(
  code: string,
  verifyPkce: (codeChallenge: string) => boolean,
): Promise<OAuthCodeRecord | null> {
  const ref = firestore.collection(COLLECTION).doc(hashCode(code));
  return firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const record = snap.data() as OAuthCodeRecord;
    if (record.used || new Date(record.expiresAt).getTime() < Date.now()) return null;
    if (!verifyPkce(record.codeChallenge)) return null;
    tx.update(ref, { used: true });
    return record;
  });
}
