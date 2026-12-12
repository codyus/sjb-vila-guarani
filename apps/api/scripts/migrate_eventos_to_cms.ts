/**
 * Migra os eventos extraídos de /evento/* (data/blog_posts_eventos_parsed.json,
 * já pós-processado por scripts/parse_eventos.py a partir do scraping bruto em
 * data/blog_posts_eventos.json) para o CMS (Firestore customPosts/postContent).
 *
 * Diferente de migrate_posts_to_cms.ts: o scraper de eventos usa o template
 * "The Events Calendar" (tribe-events), que não expõe título nem fotos reais
 * via scraping HTML estático (title=null, images=só ícones de facebook/
 * google/loading do widget, não fotos do evento) — por isso os eventos são
 * migrados SEM imagem (image=null) e com o conteúdo (título, data, descrição)
 * extraído via regex do contentText em scripts/parse_eventos.py. Decisão
 * registrada aqui: aceitável para eventos (são avisos textuais de agenda,
 * não fotorreportagens) e só eventos sem título/data detectáveis são
 * descartados (ver log "Falharam" do parse_eventos.py — 0/86 nesta execução).
 *
 * Idempotente: usa `legacySlug` (slug original do WP, prefixado "evento-"
 * para não colidir com slugs de posts normais que porventura repitam o
 * mesmo texto) para pular eventos já migrados em execuções anteriores.
 *
 * Uso:
 *   GOOGLE_APPLICATION_CREDENTIALS=... npx tsx scripts/migrate_eventos_to_cms.ts [--limit N] [--dry-run]
 */
import fs from "fs";
import path from "path";
import { createMigratedCustomPost, findCustomPostByLegacySlug } from "../src/data/customPosts";
import { setPostContent } from "../src/data/postContent";

const REPO_ROOT = path.resolve(__dirname, "../../../");
const INPUT_PATH = path.join(REPO_ROOT, "data/blog_posts_eventos_parsed.json");
const PROGRESS_LOG = path.join(REPO_ROOT, "data/.migrate_eventos_progress.jsonl");

interface ParsedEvento {
  slug: string;
  sourceUrl: string;
  title: string;
  dateISO: string;
  description: string | null;
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const limitArg = args.find((a) => a.startsWith("--limit"));
const limit = limitArg ? Number(limitArg.split("=")[1] ?? args[args.indexOf(limitArg) + 1]) : undefined;

function appendLine(filePath: string, obj: unknown): void {
  fs.appendFileSync(filePath, JSON.stringify(obj) + "\n", "utf-8");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function migrateEvento(evento: ParsedEvento): Promise<"migrated" | "skipped"> {
  const legacySlug = `evento-${evento.slug}`;
  const existing = await findCustomPostByLegacySlug(legacySlug);
  if (existing) return "skipped";

  if (dryRun) {
    console.log(`  [dry-run] migraria "${evento.title}" (${evento.dateISO})`);
    return "migrated";
  }

  const contentHtml = `<section class="post_content"><p>${escapeHtml(evento.description ?? evento.title)}</p></section>`;

  const created = await createMigratedCustomPost({
    slug: evento.slug,
    title: evento.title,
    dateText: new Date(evento.dateISO).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }),
    dateISO: evento.dateISO,
    image: null,
    legacySlug,
  });

  await setPostContent(`custom-${created.id}`, { contentHtml });

  appendLine(PROGRESS_LOG, { slug: evento.slug, newId: created.id, ts: new Date().toISOString() });
  return "migrated";
}

async function main(): Promise<void> {
  const allEventos: ParsedEvento[] = JSON.parse(fs.readFileSync(INPUT_PATH, "utf-8")).eventos;
  const eventos = limit ? allEventos.slice(0, limit) : allEventos;
  console.log(`Migrando ${eventos.length} de ${allEventos.length} eventos${dryRun ? " (DRY RUN)" : ""}...`);

  let migrated = 0;
  let skipped = 0;

  for (let i = 0; i < eventos.length; i++) {
    const evento = eventos[i];
    console.log(`[${i + 1}/${eventos.length}] ${evento.slug}`);
    const result = await migrateEvento(evento);
    if (result === "migrated") migrated += 1;
    else skipped += 1;
  }

  console.log(`\nFIM. migrados=${migrated} pulados(já existiam)=${skipped}`);
}

main().catch((err) => {
  console.error("Falha fatal na migração:", err);
  process.exit(1);
});
