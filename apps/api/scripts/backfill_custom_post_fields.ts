/**
 * Backfill dos 3 campos novos em `customPosts` (relatedCount, hidden,
 * excerpt), introduzidos pela otimização de leituras de GET
 * /api/posts/:slug e GET /api/posts (ver routes/posts.ts e
 * data/customPosts.ts). Preenche SÓ o que estiver faltando — idempotente,
 * seguro rodar mais de uma vez: um doc que já tenha os 3 campos é
 * pulado (não sobrescreve valores já corretos/ajustados manualmente).
 *
 * Por quê isso é necessário: documentos criados antes deste campo
 * existir não aparecem na query de relacionadas (orderBy("relatedCount"))
 * nem seguem corretamente a regra de "hidden" ali, porque o Firestore
 * EXCLUI do resultado de um orderBy qualquer doc que não tenha o campo
 * usado na ordenação. routes/posts.ts já tem um fallback para esse
 * cenário (completa as relacionadas com posts legados do JSON estático
 * quando sobram menos de 2 candidatas em customPosts — ver
 * pickRelatedPosts), então a rota não quebra antes deste script rodar;
 * mas a rotação fica efetivamente só entre quem já tem o campo. Rode
 * este backfill assim que possível depois do deploy do código novo.
 *
 * Cálculo de cada campo ausente:
 *   - relatedCount: usa o MENOR relatedCount já presente em outros docs
 *     da coleção (mesma regra de createCustomPost/createMigratedCustomPost
 *     para posts novos — não começa do zero, pra não monopolizar o
 *     rodízio). Se NENHUM doc da coleção já tiver o campo, usa 0.
 *   - hidden: espelha postMeta.hidden do post correspondente
 *     (custom-<id>); se não houver postMeta ou o campo não existir,
 *     assume false (visível).
 *   - excerpt: deriva de postContent.contentHtml do post (custom-<id>),
 *     removendo tags HTML e cortando em 220 caracteres; se não houver
 *     postContent, fica "" (vazio) — mesmo comportamento da rota antes
 *     da otimização, que usava "" quando não havia conteúdo.
 *
 * Uso:
 *   npx tsx scripts/backfill_custom_post_fields.ts [--dry-run|--execute] [--limit N]
 *
 * --dry-run (padrão): não escreve nada, só reporta o que faria.
 * --execute: grava de verdade os campos que estiverem faltando.
 *
 * NUNCA rode --execute contra o Firestore de produção sem autorização
 * explícita — este script não foi executado em modo --execute como
 * parte da tarefa que o criou.
 */
import { firestore } from "../src/firebaseAdmin";

const CUSTOM_POSTS_COLLECTION = "customPosts";
const POST_META_COLLECTION = "postMeta";
const POST_CONTENT_COLLECTION = "postContent";

export interface BackfillInput {
  id: string;
  hasRelatedCount: boolean;
  hasHidden: boolean;
  hasExcerpt: boolean;
  metaHidden: boolean | undefined;
  contentHtml: string | undefined;
}

export interface BackfillPlan {
  id: string;
  /** true quando o doc já tinha os 3 campos — nada a fazer (idempotência). */
  skip: boolean;
  patch: {
    relatedCount?: number;
    hidden?: boolean;
    excerpt?: string;
  };
}

/** Deriva um excerpt em texto plano (sem HTML), até 220 caracteres, igual à lógica de setCustomPostExcerpt. */
export function computeExcerpt(contentHtml: string | undefined): string {
  return (contentHtml ?? "").replace(/<[^>]+>/g, " ").slice(0, 220).trim();
}

/**
 * Calcula o patch (só com os campos faltando) para um documento. Função
 * pura — testável sem Firestore (ver tests/backfill_custom_post_fields.unit.test.ts).
 */
export function computeBackfillPlan(input: BackfillInput, minRelatedCountInCollection: number): BackfillPlan {
  if (input.hasRelatedCount && input.hasHidden && input.hasExcerpt) {
    return { id: input.id, skip: true, patch: {} };
  }

  const patch: BackfillPlan["patch"] = {};
  if (!input.hasRelatedCount) patch.relatedCount = minRelatedCountInCollection;
  if (!input.hasHidden) patch.hidden = input.metaHidden ?? false;
  if (!input.hasExcerpt) patch.excerpt = computeExcerpt(input.contentHtml);

  return { id: input.id, skip: false, patch };
}

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes("--execute");
  const dryRun = !execute; // padrão seguro: dry-run
  const limitArg = args.find((a) => a.startsWith("--limit"));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : undefined;

  console.log(
    `[start] modo=${dryRun ? "DRY-RUN (nada será gravado)" : "EXECUTE (vai gravar no Firestore)"}`
  );

  const snapshot = await firestore.collection(CUSTOM_POSTS_COLLECTION).get();
  let docs = snapshot.docs;
  if (limit) docs = docs.slice(0, limit);
  console.log(`[listagem] customPosts encontrados: ${docs.length}`);

  // Menor relatedCount já presente em QUALQUER doc da coleção (olhando
  // todos, não só os que faltam campo) — mesma regra usada para posts
  // novos em createCustomPost/createMigratedCustomPost.
  const existingRelatedCounts = snapshot.docs
    .map((d) => d.data().relatedCount)
    .filter((v): v is number => typeof v === "number");
  const minRelatedCount = existingRelatedCounts.length > 0 ? Math.min(...existingRelatedCounts) : 0;
  console.log(`[cálculo] menor relatedCount já existente na coleção: ${minRelatedCount}`);

  let skipped = 0;
  let updated = 0;
  let errors = 0;

  for (const doc of docs) {
    const data = doc.data();
    const hasRelatedCount = typeof data.relatedCount === "number";
    const hasHidden = typeof data.hidden === "boolean";
    const hasExcerpt = typeof data.excerpt === "string";

    try {
      let metaHidden: boolean | undefined;
      let contentHtml: string | undefined;

      if (!hasHidden) {
        const metaDoc = await firestore.collection(POST_META_COLLECTION).doc(`custom-${doc.id}`).get();
        metaHidden = metaDoc.exists ? (metaDoc.data()?.hidden as boolean | undefined) : undefined;
      }
      if (!hasExcerpt) {
        const contentDoc = await firestore.collection(POST_CONTENT_COLLECTION).doc(`custom-${doc.id}`).get();
        contentHtml = contentDoc.exists ? (contentDoc.data()?.contentHtml as string | undefined) : undefined;
      }

      const plan = computeBackfillPlan(
        { id: doc.id, hasRelatedCount, hasHidden, hasExcerpt, metaHidden, contentHtml },
        minRelatedCount
      );

      if (plan.skip) {
        skipped++;
        continue;
      }

      if (dryRun) {
        console.log(`[dry-run] custom-${plan.id}: aplicaria`, plan.patch);
      } else {
        await firestore.collection(CUSTOM_POSTS_COLLECTION).doc(plan.id).update(plan.patch);
        console.log(`[execute] custom-${plan.id}: gravado`, plan.patch);
      }
      updated++;
    } catch (err) {
      errors++;
      console.error(`[erro] custom-${doc.id}:`, err instanceof Error ? err.message : err);
    }
  }

  console.log("\n=== Resumo ===");
  console.log(`total avaliados: ${docs.length}`);
  console.log(`já completos (pulados): ${skipped}`);
  console.log(`atualizados${dryRun ? " (simulado)" : ""}: ${updated}`);
  console.log(`erros: ${errors}`);
  if (dryRun) console.log("\nNenhuma gravação foi feita (dry-run). Rode com --execute para gravar de verdade.");
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
