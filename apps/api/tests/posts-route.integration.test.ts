/**
 * Testes de integração de GET /api/posts e GET /api/posts/:slug contra
 * o emulador real do Firestore (ver package.json script "test" ->
 * firebase emulators:exec), medindo leituras/escritas reais via
 * instrumentação (tests/helpers/countFirestoreOps.ts) — não é
 * estimativa.
 *
 * Cobre os critérios de aceite da otimização:
 *  - GET /:slug lê no máximo 15 documentos e grava no máximo 2.
 *  - Rodízio de relacionadas: a menos escolhida (menor relatedCount)
 *    aparece primeiro, e seu relatedCount sobe depois de ser escolhida.
 *  - O shape da resposta JSON permanece o mesmo.
 *  - Mostra, com números reais, que o algoritmo ANTIGO (listAllCustomPosts
 *    + getAllPostMeta + getPostContent por item) escala com o tamanho da
 *    coleção, enquanto o NOVO não.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "http";
import { firestore } from "../src/firebaseAdmin";
import postsRouter from "../src/routes/posts";
import { listAllCustomPosts } from "../src/data/customPosts";
import { getAllPostMeta } from "../src/data/postMeta";
import { getPostContent } from "../src/data/postContent";
import { instrumentFirestore } from "./helpers/countFirestoreOps";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/posts", postsRouter);

  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Falha ao obter porta do servidor de teste.");
  baseUrl = `http://127.0.0.1:${address.port}/api/posts`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

const createdCustomIds: string[] = [];

/** Cria um customPost "completo" (customPosts + postMeta + postContent), igual ao que o admin produz. */
async function seedCustomPost(input: {
  slug: string;
  title: string;
  relatedCount: number;
  published?: boolean;
  hidden?: boolean;
  contentHtml?: string;
  excerpt?: string;
}): Promise<string> {
  const ref = firestore.collection("customPosts").doc();
  const now = new Date();
  await ref.set({
    slug: input.slug,
    title: input.title,
    dateText: now.toLocaleDateString("pt-BR"),
    dateISO: now.toISOString(),
    author: "Pe. Teste",
    image: null,
    published: input.published ?? true,
    previewToken: "tok-" + ref.id,
    createdAtMs: now.getTime(),
    relatedCount: input.relatedCount,
    hidden: input.hidden ?? false,
    excerpt: input.excerpt ?? (input.contentHtml ?? "").replace(/<[^>]+>/g, " ").slice(0, 220).trim(),
  });
  await firestore.collection("postMeta").doc(`custom-${ref.id}`).set({ hidden: input.hidden ?? false });
  await firestore
    .collection("postContent")
    .doc(`custom-${ref.id}`)
    .set({ contentHtml: input.contentHtml ?? `<p>Conteúdo de ${input.title}</p>` });
  createdCustomIds.push(ref.id);
  return ref.id;
}

afterEach(async () => {
  await Promise.all(
    createdCustomIds.splice(0).flatMap((id) => [
      firestore.collection("customPosts").doc(id).delete(),
      firestore.collection("postMeta").doc(`custom-${id}`).delete(),
      firestore.collection("postContent").doc(`custom-${id}`).delete(),
    ])
  );
});

describe("GET /api/posts/:slug — leituras/escritas no Firestore", () => {
  it("lê no máximo 15 documentos e grava no máximo 2, mesmo sem cache", async () => {
    const targetId = await seedCustomPost({
      slug: "noticia-alvo-reads",
      title: "Notícia alvo",
      relatedCount: 10,
      contentHtml: "<p>Conteúdo completo da notícia alvo.</p>",
    });
    await seedCustomPost({ slug: "relacionada-a", title: "Relacionada A", relatedCount: 1 });
    await seedCustomPost({ slug: "relacionada-b", title: "Relacionada B", relatedCount: 2 });
    await seedCustomPost({ slug: "relacionada-c", title: "Relacionada C", relatedCount: 3 });

    const instrumented = instrumentFirestore(firestore);
    try {
      const resp = await fetch(`${baseUrl}/noticia-alvo-reads`);
      const body = await resp.json();

      expect(resp.status).toBe(200);
      // Shape da resposta permanece o mesmo contrato do frontend.
      expect(body).toMatchObject({
        id: `custom-${targetId}`,
        slug: "noticia-alvo-reads",
        title: "Notícia alvo",
      });
      expect(body).toHaveProperty("contentHtml");
      expect(body).toHaveProperty("contentText");
      expect(body).toHaveProperty("images");
      expect(Array.isArray(body.relatedPosts)).toBe(true);
      expect(body.relatedPosts).toHaveProperty("length");

      console.log(
        `[medido] GET /api/posts/:slug -> reads=${instrumented.counters.reads} writes=${instrumented.counters.writes}`
      );
      expect(instrumented.counters.reads).toBeLessThanOrEqual(15);
      expect(instrumented.counters.writes).toBeLessThanOrEqual(2);
    } finally {
      instrumented.restore();
    }
  });
});

describe("GET /api/posts/:slug — rodízio de relacionadas", () => {
  it("a candidata com menor relatedCount vem primeiro e seu relatedCount sobe depois de escolhida", async () => {
    const targetId = await seedCustomPost({ slug: "alvo-rodizio", title: "Alvo rodízio", relatedCount: 50 });
    const lowestId = await seedCustomPost({ slug: "candidata-menor", title: "Candidata menor", relatedCount: 0 });
    const midId = await seedCustomPost({ slug: "candidata-media", title: "Candidata média", relatedCount: 1 });
    await seedCustomPost({ slug: "candidata-maior", title: "Candidata maior", relatedCount: 2 });

    const resp = await fetch(`${baseUrl}/alvo-rodizio`);
    const body = await resp.json();

    expect(resp.status).toBe(200);
    expect(body.id).toBe(`custom-${targetId}`);
    expect(body.relatedPosts).toHaveLength(2);
    // A menos escolhida (relatedCount=0) deve vir primeiro.
    expect(body.relatedPosts[0].id).toBe(`custom-${lowestId}`);
    expect(body.relatedPosts[1].id).toBe(`custom-${midId}`);

    const [lowestAfter, midAfter] = await Promise.all([
      firestore.collection("customPosts").doc(lowestId).get(),
      firestore.collection("customPosts").doc(midId).get(),
    ]);
    expect(lowestAfter.data()?.relatedCount).toBe(1); // 0 -> 1
    expect(midAfter.data()?.relatedCount).toBe(2); // 1 -> 2
  });

  it("notícia com relatedIds manuais não conta/incrementa rodízio", async () => {
    const manualRelatedId = await seedCustomPost({
      slug: "relacionada-manual",
      title: "Relacionada manual",
      relatedCount: 7,
    });
    const targetId = await seedCustomPost({ slug: "alvo-manual", title: "Alvo manual", relatedCount: 50 });
    await firestore
      .collection("postMeta")
      .doc(`custom-${targetId}`)
      .set({ hidden: false, relatedIds: [`custom-${manualRelatedId}`] }, { merge: true });

    const resp = await fetch(`${baseUrl}/alvo-manual`);
    const body = await resp.json();

    expect(body.relatedPosts).toHaveLength(1);
    expect(body.relatedPosts[0].id).toBe(`custom-${manualRelatedId}`);

    const after = await firestore.collection("customPosts").doc(manualRelatedId).get();
    expect(after.data()?.relatedCount).toBe(7); // não incrementou
  });
});

describe("GET /api/posts/:slug — comparação real ANTES (algoritmo antigo) vs DEPOIS (rota atual)", () => {
  it("o algoritmo antigo escala com o tamanho da coleção; a rota nova não", async () => {
    const POOL_SIZE = 20;
    const targetId = await seedCustomPost({ slug: "alvo-escala", title: "Alvo escala", relatedCount: 999 });
    for (let i = 0; i < POOL_SIZE; i++) {
      await seedCustomPost({ slug: `pool-escala-${i}`, title: `Pool ${i}`, relatedCount: i });
    }

    // ANTES: reproduz literalmente o que routes/posts.ts fazia antes da
    // otimização (ainda existem no código, usadas por outras rotas) —
    // listar TODAS as customPosts, ler TODO o postMeta, e ler o
    // postContent de CADA post visível só para montar o excerpt.
    const before = instrumentFirestore(firestore);
    const allCustomPosts = await listAllCustomPosts();
    const allMeta = await getAllPostMeta();
    const visible = allCustomPosts.filter((p) => p.published && !allMeta[`custom-${p.id}`]?.hidden);
    await Promise.all(visible.map((p) => getPostContent(`custom-${p.id}`)));
    const readsBefore = before.counters.reads;
    before.restore();

    // DEPOIS: rota atual, mesma coleção/mesmo tamanho.
    const after = instrumentFirestore(firestore);
    const resp = await fetch(`${baseUrl}/alvo-escala`);
    await resp.json();
    const readsAfter = after.counters.reads;
    after.restore();

    console.log(
      `[medido] coleção com ${POOL_SIZE + 1} customPosts -> ANTES=${readsBefore} leituras, DEPOIS=${readsAfter} leituras`
    );

    expect(resp.status).toBe(200);
    expect(readsAfter).toBeLessThanOrEqual(15);
    // O algoritmo antigo lê pelo menos 1 doc por post da coleção (via
    // listAllCustomPosts) + 1 por postMeta (getAllPostMeta, 1 query) +
    // 1 por postContent de cada visível — cresce com POOL_SIZE.
    expect(readsBefore).toBeGreaterThan(readsAfter);
    expect(readsBefore).toBeGreaterThanOrEqual(POOL_SIZE + 1);

    void targetId;
  });
});
