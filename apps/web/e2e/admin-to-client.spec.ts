import { test, expect } from "@playwright/test";
import {
  createTestAdmin,
  deleteTestAdmin,
  deleteTestPost,
  type TestAdminUser,
} from "./firebase-admin-helpers";

/**
 * Teste ponta a ponta: cria conteúdo pelo CMS (admin) e valida que ele
 * aparece corretamente no site público (cliente).
 *
 * Ver apps/web/e2e/README.md para pré-requisitos e como rodar.
 */

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variável de ambiente ${name} não definida — veja apps/web/e2e/README.md`);
  }
  return value;
}

let testAdmin: TestAdminUser;
let testPostDocId: string | null = null;

test.beforeAll(async () => {
  testAdmin = await createTestAdmin();
});

test.afterAll(async () => {
  // Limpeza best-effort: nunca deixar usuário/post de teste para trás,
  // mesmo que o teste tenha falhado no meio do caminho.
  if (testPostDocId) {
    await deleteTestPost(testPostDocId).catch((err) =>
      console.error("Falha ao limpar post de teste:", err)
    );
  }
  if (testAdmin) {
    await deleteTestAdmin(testAdmin).catch((err) =>
      console.error("Falha ao limpar usuário de teste:", err)
    );
  }
});

test("notícia criada no admin aparece no site público (busca + detalhe)", async ({ page }) => {
  const baseUrl = requireEnv("E2E_BASE_URL");
  const title = `E2E Teste ${Date.now()}`;

  // 1. Login no admin com o usuário de teste.
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log("BROWSER CONSOLE ERROR:", msg.text());
  });
  page.on("pageerror", (err) => console.log("BROWSER PAGE ERROR:", err.message));

  await page.goto(`${baseUrl}/admin/login`);
  await page.locator('input[type="email"]').fill(testAdmin.email);
  await page.locator('input[type="password"]').fill(testAdmin.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(`${baseUrl}/admin`);

  // 2. Criar notícia de teste.
  await page.goto(`${baseUrl}/admin/noticias/nova`);
  await page.locator('input[placeholder="Título da notícia"]').fill(title);
  const editor = page.getByRole("textbox", { name: "Conteúdo da notícia" });
  await editor.evaluate((el, text) => {
    (el as HTMLElement).focus();
    document.execCommand("insertText", false, text);
  }, "Conteúdo de teste criado automaticamente pelo teste E2E.");
  await page.getByRole("button", { name: "Criar notícia" }).click();

  await page.waitForURL(/\/admin\/noticias\/custom-/);
  await page.waitForTimeout(2_000); // dá tempo da página de edição montar e buscar os dados do post
  const docId = page.url().split("/admin/noticias/custom-")[1];
  testPostDocId = docId;

  const salvarBtn = page.getByRole("button", { name: "Salvar conteúdo" });
  await salvarBtn.waitFor({ state: "visible", timeout: 30_000 });
  await Promise.all([
    page.waitForResponse(
      (res) => res.request().method() !== "GET" && res.url().includes(docId!),
      { timeout: 15_000 }
    ),
    salvarBtn.click(),
  ]);
  await page.waitForTimeout(1_500);

  // 3. Validar no site público: busca reflete o título e retorna o post.
  // A UI pode exibir o título em caixa alta via CSS (text-transform), então
  // o match de texto é case-insensitive. Pode levar alguns segundos até o
  // conteúdo ficar disponível; tenta algumas vezes antes de desistir.
  const resultLink = page.locator("a", { hasText: new RegExp(title, "i") }).first();
  await expect(async () => {
    await page.goto(`${baseUrl}/acontece-na-paroquia?q=${encodeURIComponent(title)}`);
    await expect(page).toHaveTitle(new RegExp(`Busca por ${title}`));
    await expect(resultLink).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 30_000, intervals: [2_000, 3_000, 5_000] });

  // 4. Validar a página de detalhe (slug derivado do título).
  const href = await resultLink.getAttribute("href");
  expect(href).toBeTruthy();
  await page.goto(`${baseUrl}${href}`);
  await expect(page.getByText(title, { exact: false })).toBeVisible();
  await expect(
    page.getByText("Conteúdo de teste criado automaticamente pelo teste E2E.")
  ).toBeVisible();
});
