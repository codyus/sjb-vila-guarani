/**
 * Job diário (agendado para meia-noite via Hermes cronjob) que exclui
 * DEFINITIVAMENTE os posts de "Acontece na Paróquia" que estão na lixeira
 * (postMeta.deletedAtMs) há mais de 7 dias, junto com os recursos que só
 * pertencem a eles: conteúdo (postContent), imagens no bucket (só para
 * posts custom-*, cujas imagens passaram pelo pipeline de upload do
 * admin) e referências a eles em `relatedIds` de outros posts.
 *
 * Posts legados (scraping, ids sem o prefixo "custom-") não têm um
 * documento próprio no Firestore para apagar — a "exclusão definitiva"
 * pra eles, na prática, é manter postMeta.deletedAtMs para sempre (não
 * removemos o doc de meta, senão o post voltaria a aparecer no site por
 * falta de override). Decisão registrada aqui por não ter onde mais
 * documentar essa assimetria.
 *
 * Uso: GOOGLE_APPLICATION_CREDENTIALS=... npx tsx scripts/cleanup_trashed_posts.ts
 */
import { getAllPostMeta, setPostMeta, deletePostMeta } from "../src/data/postMeta";
import { deletePostContent, getPostContent } from "../src/data/postContent";
import { getCustomPost, deleteCustomPost } from "../src/data/customPosts";
import { deleteMediaByUrl } from "../src/services/mediaStorage";
import { MEDIA_BASE_URL } from "../src/config";

const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function extractContentImageUrls(html: string): string[] {
  const urls: string[] = [];
  const regex = /<img[^>]+src="([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    if (match[1].startsWith(MEDIA_BASE_URL)) urls.push(match[1]);
  }
  return urls;
}

async function main() {
  const metaById = await getAllPostMeta();
  const now = Date.now();
  const expired = Object.entries(metaById).filter(
    ([, meta]) => meta.deletedAtMs && now - meta.deletedAtMs >= RETENTION_MS
  );

  console.log(`Posts na lixeira há mais de 7 dias: ${expired.length}`);
  if (expired.length === 0) return;

  const expiredIds = new Set(expired.map(([id]) => id));

  // 1) Remove a referência desses ids em relatedIds de QUALQUER outro post
  //    (inclusive entre si), pra não sobrar link morto no site.
  const metaEntries = Object.entries(metaById);
  for (const [id, meta] of metaEntries) {
    if (!meta.relatedIds?.length) continue;
    const filtered = meta.relatedIds.filter((rid) => !expiredIds.has(rid));
    if (filtered.length !== meta.relatedIds.length) {
      await setPostMeta(id, { relatedIds: filtered });
      console.log(`  relatedIds limpos em ${id}`);
    }
  }

  // 2) Exclui definitivamente cada post expirado e seus recursos.
  for (const [id] of expired) {
    const content = await getPostContent(id);
    const imageUrls = content?.contentHtml ? extractContentImageUrls(content.contentHtml) : [];

    if (id.startsWith("custom-")) {
      const customId = id.slice("custom-".length);
      const custom = await getCustomPost(customId);
      if (custom) {
        if (custom.image) imageUrls.push(custom.image);
        if (custom.images?.length) imageUrls.push(...custom.images);
      }
      for (const url of Array.from(new Set(imageUrls))) {
        try {
          await deleteMediaByUrl(url);
        } catch (err) {
          console.error(`  falha ao apagar imagem ${url} de ${id}:`, (err as Error).message);
        }
      }
      await deleteCustomPost(customId);
      await deletePostContent(id);
      await deletePostMeta(id);
      console.log(`  excluído definitivamente: ${id} (${imageUrls.length} imagem(ns) removida(s))`);
    } else {
      // Post legado: sem documento próprio pra apagar — mantém o override
      // de postMeta (deletedAtMs/hidden) permanentemente, só documentando.
      console.log(`  ${id} é legado (scraping): mantido oculto permanentemente, nada mais a limpar.`);
    }
  }

  console.log("Limpeza concluída.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
