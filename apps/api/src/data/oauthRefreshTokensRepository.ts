/**
 * Refresh tokens do servidor MCP autenticado — permitem que o Claude/
 * ChatGPT renove o access token sozinho, sem o usuário logar de novo.
 *
 * Guardamos só o hash (sha256) do token, nunca o valor puro. Rotação:
 * cada uso de um refresh token o invalida e emite um novo com o mesmo
 * `familyId` — se um token já usado (revogado) for apresentado de
 * novo, é sinal de token roubado/duplicado: revogamos a família
 * inteira na hora (RFC 6819 §5.2.2.3 - refresh token reuse detection).
 *
 * `familyId` = a própria "conexão MCP" visível pro usuário na tela de
 * administração (uma por client+login), para permitir revogar a
 * qualquer momento.
 */
import { createHash, randomBytes } from "crypto";
import { firestore } from "../firebaseAdmin";
import type { AdminRole } from "../middleware/auth";

const COLLECTION = "mcpRefreshTokens";
const TTL_DAYS = 90;

export interface RefreshTokenRecord {
  tokenHash: string;
  familyId: string;
  clientId: string;
  clientName: string;
  uid: string;
  email: string;
  role: AdminRole;
  revoked: boolean;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

export async function createRefreshToken(input: {
  familyId?: string;
  clientId: string;
  clientName: string;
  uid: string;
  email: string;
  role: AdminRole;
}): Promise<{ token: string; familyId: string }> {
  const token = generateToken();
  const familyId = input.familyId ?? randomBytes(16).toString("hex");
  const now = new Date();
  const record: RefreshTokenRecord = {
    tokenHash: hashToken(token),
    familyId,
    clientId: input.clientId,
    clientName: input.clientName,
    uid: input.uid,
    email: input.email,
    role: input.role,
    revoked: false,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + TTL_DAYS * 86_400_000).toISOString(),
    lastUsedAt: null,
  };
  await firestore.collection(COLLECTION).doc(record.tokenHash).set(record);
  return { token, familyId };
}

/**
 * Consome um refresh token: se válido, revoga ele e devolve os dados
 * pra emitir o próximo par (rotação). Se o token já tiver sido usado
 * antes (revoked=true) mas ainda existir o doc, é reuso — revoga a
 * família inteira e retorna null (força o usuário a conectar de novo).
 */
export async function rotateRefreshToken(token: string): Promise<RefreshTokenRecord | null> {
  const ref = firestore.collection(COLLECTION).doc(hashToken(token));
  const snap = await ref.get();
  if (!snap.exists) return null;
  const record = snap.data() as RefreshTokenRecord;

  if (record.revoked) {
    await revokeFamily(record.familyId);
    return null;
  }
  if (new Date(record.expiresAt).getTime() < Date.now()) return null;

  await ref.update({ revoked: true, lastUsedAt: new Date().toISOString() });
  return record;
}

export async function revokeFamily(familyId: string): Promise<void> {
  const snap = await firestore.collection(COLLECTION).where("familyId", "==", familyId).get();
  const batch = firestore.batch();
  snap.docs.forEach((doc) => batch.update(doc.ref, { revoked: true }));
  await batch.commit();
}

/** Uma linha por conexão (família) ativa — pra tela "Conexões MCP". */
export interface McpConnectionSummary {
  familyId: string;
  clientId: string;
  clientName: string;
  email: string;
  role: AdminRole;
  createdAt: string;
  lastUsedAt: string | null;
}

export async function listActiveConnectionsForEmail(email: string): Promise<McpConnectionSummary[]> {
  const snap = await firestore
    .collection(COLLECTION)
    .where("email", "==", email)
    .where("revoked", "==", false)
    .get();
  const byFamily = new Map<string, McpConnectionSummary>();
  for (const doc of snap.docs) {
    const r = doc.data() as RefreshTokenRecord;
    const existing = byFamily.get(r.familyId);
    if (!existing || r.createdAt > existing.createdAt) {
      byFamily.set(r.familyId, {
        familyId: r.familyId,
        clientId: r.clientId,
        clientName: r.clientName,
        email: r.email,
        role: r.role,
        createdAt: r.createdAt,
        lastUsedAt: r.lastUsedAt,
      });
    }
  }
  return [...byFamily.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function listAllActiveConnections(): Promise<McpConnectionSummary[]> {
  const snap = await firestore.collection(COLLECTION).where("revoked", "==", false).get();
  const byFamily = new Map<string, McpConnectionSummary>();
  for (const doc of snap.docs) {
    const r = doc.data() as RefreshTokenRecord;
    const existing = byFamily.get(r.familyId);
    if (!existing || r.createdAt > existing.createdAt) {
      byFamily.set(r.familyId, {
        familyId: r.familyId,
        clientId: r.clientId,
        clientName: r.clientName,
        email: r.email,
        role: r.role,
        createdAt: r.createdAt,
        lastUsedAt: r.lastUsedAt,
      });
    }
  }
  return [...byFamily.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
