import { test, expect } from "@playwright/test";

/**
 * Teste de "fumaça" (smoke test) do boot do frontend.
 *
 * Criado após o incidente de produção de 2026-12-18: o SDK Firebase
 * Installations (usado pelo Performance Monitoring) lançava
 * `FirebaseError: Installations: Missing App configuration value: "appId"`
 * durante a hidratação do root layout, derrubando a aplicação inteira no
 * navegador — sem nunca aparecer como erro HTTP/servidor (o Cloud Run /
 * Firebase App Hosting continuava respondendo 200 normalmente; o crash era
 * 100% client-side, depois da página já ter sido servida). Ver PR #132.
 *
 * Este teste roda contra uma build de produção real (`next build` +
 * `next start`, orquestrado pelo workflow de CI `.github/workflows/ci.yml`)
 * e falha se QUALQUER exceção não tratada ou erro de console aparecer no
 * navegador ao carregar as páginas públicas principais. É a rede de
 * segurança para esse tipo de regressão: qualquer SDK client-side (Firebase,
 * analytics, etc.) que passe a lançar uma exceção não tratada durante o
 * boot/hidratação do root layout deve quebrar este teste, e portanto o CI,
 * antes de chegar a produção.
 */

const BASE_URL = process.env.E2E_SMOKE_BASE_URL ?? "http://localhost:8080";

// Páginas centrais: todas passam pelo root layout compartilhado (onde
// vivem os SDKs de analytics/performance) e são rotas públicas estáticas,
// sem depender de dados dinâmicos/seed específicos de ambiente.
const PAGES_TO_CHECK = ["/", "/pastorais", "/sacramentos", "/missa-presencial", "/bazar-solidario"];

for (const path of PAGES_TO_CHECK) {
  test(`página ${path} carrega sem erro de boot no navegador`, async ({ page }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];

    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });

    const response = await page.goto(`${BASE_URL}${path}`, { waitUntil: "load" });

    // Dá tempo para exceções assíncronas de SDKs inicializados em
    // useEffect (ex.: Firebase Performance/Installations) aparecerem —
    // foi exatamente esse tipo de erro, disparado após o load, que causou
    // o incidente real.
    await page.waitForTimeout(1_500);

    // A resposta HTTP pode vir 200 mesmo com um crash client-side (foi
    // exatamente o que aconteceu no incidente real) — por isso o teste
    // nunca deve confiar só no status HTTP.
    expect(response?.status(), `status HTTP de ${path}`).toBeLessThan(500);

    // O root layout precisa ter renderizado algo visível (não uma tela em
    // branco deixada por um error boundary sem fallback).
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.trim().length, `corpo da página ${path} está vazio`).toBeGreaterThan(0);

    expect(
      pageErrors,
      `exceções não tratadas no navegador em ${path}:\n${pageErrors.join("\n")}`
    ).toEqual([]);
    expect(
      consoleErrors,
      `erros de console no navegador em ${path}:\n${consoleErrors.join("\n")}`
    ).toEqual([]);
  });
}
