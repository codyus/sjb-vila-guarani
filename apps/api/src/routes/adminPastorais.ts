/**
 * CRUD administrativo da coleção Firestore `pastorais` (issue #42).
 * Criar/editar/ocultar/reordenar exigem papel admin (ou superadmin);
 * excluir exige superadmin. Toda mutação grava no log de auditoria
 * (ver services/auditLog.ts).
 */
import { Router } from "express";
import { requireAdmin, requireSuperAdmin, requireAuth } from "../middleware/auth";
import { logAdminAction } from "../services/auditLog";
import { hasUpdateConflict } from "../services/optimisticConcurrency";
import {
  createPastoral,
  deletePastoral,
  getPastoralDoc,
  listAllPastorais,
  seedPastoraisFromExtracted,
  reorderPastorais,
  updatePastoral,
} from "../data/pastoraisRepository";

const router = Router();

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** Lista todas as pastorais (inclusive ocultas), para a tela de gestão. */
router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  const pastorais = await seedPastoraisFromExtracted();
  res.json(pastorais);
});

/** Cria uma pastoral nova (entra no fim da ordem). */
router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const { title, subtitle, summary } = req.body as {
    title?: unknown;
    subtitle?: unknown;
    summary?: unknown;
  };

  if (!isNonEmptyString(title)) {
    res.status(400).json({ error: "title é obrigatório" });
    return;
  }
  if (!isNonEmptyString(summary)) {
    res.status(400).json({ error: "summary é obrigatório" });
    return;
  }
  if (subtitle !== undefined && typeof subtitle !== "string") {
    res.status(400).json({ error: "subtitle deve ser uma string" });
    return;
  }

  const created = await createPastoral({
    title: title.trim(),
    summary: summary.trim(),
    subtitle: subtitle?.trim() || undefined,
  });

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "create",
    entityType: "pastoral",
    entityId: created.id,
    after: created,
  });

  res.status(201).json(created);
});

/** Edita título/subtítulo/resumo e/ou alterna visibilidade de uma pastoral. */
router.patch("/:id", requireAuth, requireAdmin, async (req, res) => {
  const { title, subtitle, summary, hidden, expectedUpdatedAt } = req.body as {
    title?: unknown;
    subtitle?: unknown;
    summary?: unknown;
    hidden?: unknown;
    expectedUpdatedAt?: unknown;
  };

  if (title !== undefined && !isNonEmptyString(title)) {
    res.status(400).json({ error: "title não pode ser vazio" });
    return;
  }
  if (summary !== undefined && !isNonEmptyString(summary)) {
    res.status(400).json({ error: "summary não pode ser vazio" });
    return;
  }
  if (subtitle !== undefined && typeof subtitle !== "string") {
    res.status(400).json({ error: "subtitle deve ser uma string" });
    return;
  }
  if (hidden !== undefined && typeof hidden !== "boolean") {
    res.status(400).json({ error: "hidden deve ser um booleano" });
    return;
  }

  const before = await getPastoralDoc(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Pastoral não encontrada" });
    return;
  }

  if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }

  const updated = await updatePastoral(
    req.params.id,
    {
      ...(title !== undefined ? { title: (title as string).trim() } : {}),
      ...(summary !== undefined ? { summary: (summary as string).trim() } : {}),
      ...(subtitle !== undefined ? { subtitle: (subtitle as string).trim() } : {}),
      ...(hidden !== undefined ? { hidden: hidden as boolean } : {}),
    },
    req.user!.email
  );

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: hidden !== undefined && Object.keys(req.body ?? {}).length === 1 ? "hide" : "update",
    entityType: "pastoral",
    entityId: req.params.id,
    before,
    after: updated,
  });

  res.json(updated);
});

/** Reordena a lista inteira: body { orderedIds: string[] } na nova ordem. */
router.patch("/reorder/all", requireAuth, requireAdmin, async (req, res) => {
  const { orderedIds } = req.body as { orderedIds?: unknown };
  if (!Array.isArray(orderedIds) || !orderedIds.every((id) => typeof id === "string")) {
    res.status(400).json({ error: "orderedIds deve ser um array de strings" });
    return;
  }

  const before = await listAllPastorais();
  const after = await reorderPastorais(orderedIds);

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "reorder",
    entityType: "pastoral",
    entityId: "all",
    before: before.map((p) => ({ id: p.id, order: p.order })),
    after: after.map((p) => ({ id: p.id, order: p.order })),
  });

  res.json(after);
});

/** Exclui uma pastoral — exige superadmin (ação irreversível). */
router.delete("/:id", requireAuth, requireSuperAdmin, async (req, res) => {
  const before = await getPastoralDoc(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Pastoral não encontrada" });
    return;
  }

  await deletePastoral(req.params.id);

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "delete",
    entityType: "pastoral",
    entityId: req.params.id,
    before,
  });

  res.json({ ok: true });
});

export default router;
