/**
 * Presença de edição simultânea: avisa um admin quando outra pessoa já
 * está editando a mesma entidade (sacramento, post, home-hero etc),
 * para reduzir o risco de duas pessoas sobrescreverem uma à outra.
 *
 * Não há limpeza automática das sessões antigas: cada leitura filtra
 * por `lastSeen` dentro dos últimos 30s, então sessões expiradas
 * simplesmente deixam de aparecer, sem precisar de um cron de limpeza.
 */
import { Router } from "express";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { firestore } from "../firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";

const router = Router();
const COLLECTION = "editingSessions";

/** Janela de "ainda está editando": sessões mais velhas que isso são ignoradas. */
const PRESENCE_WINDOW_MS = 30_000;

function sessionKey(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

interface EditingSessionEntry {
  by: string;
  lastSeen: string;
}

/**
 * Registra/atualiza a própria presença e devolve quem mais (além de
 * quem chamou) está editando essa mesma entidade agora.
 */
router.post("/:entityType/:entityId/heartbeat", requireAuth, requireAdmin, async (req, res) => {
  const { entityType, entityId } = req.params;
  const key = sessionKey(entityType, entityId);
  const email = req.user!.email;
  const nowMs = Date.now();

  const docRef = firestore.collection(COLLECTION).doc(key);
  await docRef.set(
    {
      sessions: {
        [email]: { by: email, lastSeen: FieldValue.serverTimestamp() },
      },
    },
    { merge: true }
  );

  const snapshot = await docRef.get();
  const data = snapshot.data() as { sessions?: Record<string, { by: string; lastSeen?: FirebaseFirestore.Timestamp }> } | undefined;
  const sessions = data?.sessions ?? {};

  const others: EditingSessionEntry[] = Object.values(sessions)
    .filter((entry) => entry.by !== email)
    .filter((entry) => {
      const lastSeenMs = entry.lastSeen?.toMillis?.() ?? 0;
      return nowMs - lastSeenMs <= PRESENCE_WINDOW_MS;
    })
    .map((entry) => ({ by: entry.by, lastSeen: entry.lastSeen!.toDate().toISOString() }));

  res.json({ others });
});

/** Remove a própria sessão dessa entidade — chamado ao sair do editor. */
router.delete("/:entityType/:entityId", requireAuth, requireAdmin, async (req, res) => {
  const { entityType, entityId } = req.params;
  const key = sessionKey(entityType, entityId);
  const email = req.user!.email;

  await firestore
    .collection(COLLECTION)
    .doc(key)
    .set({ sessions: { [email]: FieldValue.delete() } }, { merge: true });

  res.json({ ok: true });
});

export default router;
