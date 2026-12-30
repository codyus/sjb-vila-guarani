/**
 * CRUD administrativo da coleção Firestore `sacramentos` (pedido do
 * Alexandre: gerenciador isolado para os textos da página pública
 * /sacramentos, coleção própria, não reaproveita `pastorais`).
 * Criar/editar/ocultar/reordenar exigem papel admin (ou superadmin);
 * excluir exige superadmin. Toda mutação grava no log de auditoria
 * (ver services/auditLog.ts).
 */
import { Router } from "express";
import { requireAdmin, requireSuperAdmin, requireAuth } from "../middleware/auth";
import { logAdminAction } from "../services/auditLog";
import { hasUpdateConflict } from "../services/optimisticConcurrency";
import {
  createSacramento,
  deleteSacramento,
  getSacramentoDoc,
  listAllSacramentos,
  seedSacramentosFromStatic,
  reorderSacramentos,
  updateSacramento,
} from "../data/sacramentosRepository";

const router = Router();

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** Lista todos os sacramentos (inclusive ocultos), para a tela de gestão. */
router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  const sacramentos = await seedSacramentosFromStatic();
  res.json(sacramentos);
});

/** Cria um sacramento novo (entra no fim da ordem). */
router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const { nome, slug, descricao, requisitos } = req.body as {
    nome?: unknown;
    slug?: unknown;
    descricao?: unknown;
    requisitos?: unknown;
  };

  if (!isNonEmptyString(nome)) {
    res.status(400).json({ error: "nome é obrigatório" });
    return;
  }
  if (!isNonEmptyString(slug)) {
    res.status(400).json({ error: "slug é obrigatório" });
    return;
  }
  if (!isNonEmptyString(descricao)) {
    res.status(400).json({ error: "descricao é obrigatória" });
    return;
  }
  if (requisitos !== undefined && !isStringArray(requisitos)) {
    res.status(400).json({ error: "requisitos deve ser um array de strings" });
    return;
  }

  const created = await createSacramento({
    nome: nome.trim(),
    slug: slug.trim(),
    descricao: descricao.trim(),
    requisitos: (requisitos as string[] | undefined)?.map((r) => r.trim()).filter(Boolean) ?? [],
  });

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "create",
    entityType: "sacramento",
    entityId: created.id,
    after: created,
  });

  res.status(201).json(created);
});

/** Edita nome/slug/descrição/requisitos e/ou alterna visibilidade de um sacramento. */
router.patch("/:id", requireAuth, requireAdmin, async (req, res) => {
  const { nome, slug, descricao, requisitos, hidden, expectedUpdatedAt } = req.body as {
    nome?: unknown;
    slug?: unknown;
    descricao?: unknown;
    requisitos?: unknown;
    hidden?: unknown;
    expectedUpdatedAt?: unknown;
  };

  if (nome !== undefined && !isNonEmptyString(nome)) {
    res.status(400).json({ error: "nome não pode ser vazio" });
    return;
  }
  if (slug !== undefined && !isNonEmptyString(slug)) {
    res.status(400).json({ error: "slug não pode ser vazio" });
    return;
  }
  if (descricao !== undefined && !isNonEmptyString(descricao)) {
    res.status(400).json({ error: "descricao não pode ser vazia" });
    return;
  }
  if (requisitos !== undefined && !isStringArray(requisitos)) {
    res.status(400).json({ error: "requisitos deve ser um array de strings" });
    return;
  }
  if (hidden !== undefined && typeof hidden !== "boolean") {
    res.status(400).json({ error: "hidden deve ser um booleano" });
    return;
  }

  const before = await getSacramentoDoc(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Sacramento não encontrado" });
    return;
  }

  if (hasUpdateConflict(before.updatedAt, expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }

  const updated = await updateSacramento(
    req.params.id,
    {
      ...(nome !== undefined ? { nome: (nome as string).trim() } : {}),
      ...(slug !== undefined ? { slug: (slug as string).trim() } : {}),
      ...(descricao !== undefined ? { descricao: (descricao as string).trim() } : {}),
      ...(requisitos !== undefined
        ? { requisitos: (requisitos as string[]).map((r) => r.trim()).filter(Boolean) }
        : {}),
      ...(hidden !== undefined ? { hidden: hidden as boolean } : {}),
    },
    req.user!.email
  );

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: hidden !== undefined && Object.keys(req.body ?? {}).length === 1 ? "hide" : "update",
    entityType: "sacramento",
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

  const before = await listAllSacramentos();
  const after = await reorderSacramentos(orderedIds);

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "reorder",
    entityType: "sacramento",
    entityId: "all",
    before: before.map((s) => ({ id: s.id, order: s.order })),
    after: after.map((s) => ({ id: s.id, order: s.order })),
  });

  res.json(after);
});

/** Exclui um sacramento — exige superadmin (ação irreversível). */
router.delete("/:id", requireAuth, requireSuperAdmin, async (req, res) => {
  const before = await getSacramentoDoc(req.params.id);
  if (!before) {
    res.status(404).json({ error: "Sacramento não encontrado" });
    return;
  }

  await deleteSacramento(req.params.id);

  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "delete",
    entityType: "sacramento",
    entityId: req.params.id,
    before,
  });

  res.json({ ok: true });
});

export default router;
