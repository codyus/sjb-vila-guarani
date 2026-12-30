import { Router } from "express";
import { requireAdmin, requireAuth } from "../middleware/auth";
import {
  getMissaPresencialConfig,
  setMissaPresencialConfig,
  type MissaPresencialConfig,
  type MissaPresencialGroup,
} from "../data/missaPresencialRepository";
import { sanitizePostHtml } from "../services/postHtml";
import { logAdminAction } from "../services/auditLog";
import { hasUpdateConflict } from "../services/optimisticConcurrency";

const router = Router();

function validate(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return "Corpo inválido";
  const value = body as Record<string, unknown>;
  if (typeof value.title !== "string" || !value.title.trim()) return "title é obrigatório";
  if (typeof value.introHtml !== "string") return "introHtml deve ser uma string";
  if (!Array.isArray(value.groups)) return "groups deve ser um array";

  for (const group of value.groups) {
    if (typeof group !== "object" || group === null) return "cada grupo deve ser um objeto";
    const item = group as Record<string, unknown>;
    if (typeof item.id !== "string" || !item.id.trim()) return "cada grupo precisa de id";
    if (typeof item.title !== "string" || !item.title.trim()) return "cada grupo precisa de título";
    if (typeof item.subtitle !== "string") return "subtitle deve ser uma string";
    if (typeof item.contentHtml !== "string") return "contentHtml deve ser uma string";
    if (typeof item.order !== "number") return "order deve ser numérico";
    if (typeof item.hidden !== "boolean") return "hidden deve ser booleano";
  }
  return null;
}

function normalize(body: Record<string, unknown>): MissaPresencialConfig {
  const groups = (body.groups as MissaPresencialGroup[])
    .map((group) => ({
      id: group.id.trim(),
      title: group.title.trim(),
      subtitle: group.subtitle.trim(),
      contentHtml: sanitizePostHtml(group.contentHtml),
      order: group.order,
      hidden: group.hidden,
    }))
    .sort((a, b) => a.order - b.order)
    .map((group, index) => ({ ...group, order: index }));

  return {
    id: "missa-presencial",
    title: String(body.title).trim(),
    introHtml: sanitizePostHtml(String(body.introHtml)),
    groups,
  };
}

router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  res.json(await getMissaPresencialConfig());
});

router.put("/", requireAuth, requireAdmin, async (req, res) => {
  const error = validate(req.body);
  if (error) {
    res.status(400).json({ error });
    return;
  }

  const before = await getMissaPresencialConfig();
  const body = req.body as Record<string, unknown>;
  if (hasUpdateConflict(before.updatedAt, body.expectedUpdatedAt)) {
    res.status(409).json({ error: "conflict", latest: before });
    return;
  }

  const config = normalize(body);
  await setMissaPresencialConfig(config, req.user!.email);
  await logAdminAction({
    actor: req.user!.email,
    role: req.user!.role,
    ip: req.user!.ip,
    action: "update",
    entityType: "missaPresencial",
    entityId: config.id,
    before,
    after: config,
  });
  res.json(await getMissaPresencialConfig());
});

export default router;
