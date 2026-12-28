/**
 * Teste unitário da lógica pura do script de backfill
 * (scripts/backfill_custom_post_fields.ts) — não toca o Firestore,
 * valida só o cálculo de computeBackfillPlan/computeExcerpt com dados
 * mockados, como pedido na tarefa (a parte --execute não é testada
 * aqui nem rodada contra o Firestore real).
 */
import { describe, expect, it } from "vitest";
import { computeBackfillPlan, computeExcerpt } from "../scripts/backfill_custom_post_fields";

describe("computeExcerpt", () => {
  it("remove tags HTML e corta em até 220 caracteres (antes do trim)", () => {
    const html = `<p>${"a".repeat(300)}</p>`;
    const excerpt = computeExcerpt(html);
    expect(excerpt).not.toContain("<");
    expect(excerpt.length).toBeLessThanOrEqual(220);
    expect(excerpt.length).toBeGreaterThan(200);
  });

  it("retorna vazio quando não há conteúdo", () => {
    expect(computeExcerpt(undefined)).toBe("");
  });
});

describe("computeBackfillPlan", () => {
  it("pula (skip) um doc que já tem os 3 campos — idempotente", () => {
    const plan = computeBackfillPlan(
      { id: "a", hasRelatedCount: true, hasHidden: true, hasExcerpt: true, metaHidden: undefined, contentHtml: undefined },
      0
    );
    expect(plan.skip).toBe(true);
    expect(plan.patch).toEqual({});
  });

  it("preenche só os campos faltando, mantendo os já presentes intocados", () => {
    const plan = computeBackfillPlan(
      {
        id: "b",
        hasRelatedCount: false,
        hasHidden: true,
        hasExcerpt: false,
        metaHidden: true,
        contentHtml: "<p>Texto de exemplo</p>",
      },
      5
    );
    expect(plan.skip).toBe(false);
    expect(plan.patch).toEqual({ relatedCount: 5, excerpt: "Texto de exemplo" });
    expect(plan.patch).not.toHaveProperty("hidden");
  });

  it("relatedCount ausente usa o menor valor já existente na coleção (não zero)", () => {
    const plan = computeBackfillPlan(
      { id: "c", hasRelatedCount: false, hasHidden: true, hasExcerpt: true, metaHidden: undefined, contentHtml: undefined },
      42
    );
    expect(plan.patch.relatedCount).toBe(42);
  });

  it("hidden ausente espelha postMeta.hidden; sem postMeta vira false", () => {
    const withMeta = computeBackfillPlan(
      { id: "d", hasRelatedCount: true, hasHidden: false, hasExcerpt: true, metaHidden: true, contentHtml: undefined },
      0
    );
    expect(withMeta.patch.hidden).toBe(true);

    const withoutMeta = computeBackfillPlan(
      { id: "e", hasRelatedCount: true, hasHidden: false, hasExcerpt: true, metaHidden: undefined, contentHtml: undefined },
      0
    );
    expect(withoutMeta.patch.hidden).toBe(false);
  });

  it("excerpt ausente deriva de contentHtml; sem postContent vira string vazia", () => {
    const withContent = computeBackfillPlan(
      { id: "f", hasRelatedCount: true, hasHidden: true, hasExcerpt: false, metaHidden: undefined, contentHtml: "<b>Olá</b> mundo" },
      0
    );
    expect(withContent.patch.excerpt).toBe("Olá  mundo");

    const withoutContent = computeBackfillPlan(
      { id: "g", hasRelatedCount: true, hasHidden: true, hasExcerpt: false, metaHidden: undefined, contentHtml: undefined },
      0
    );
    expect(withoutContent.patch.excerpt).toBe("");
  });
});
