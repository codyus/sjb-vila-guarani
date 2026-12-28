import { test, expect } from "@playwright/test";
import { PNG } from "pngjs";

/**
 * Regressão: o mapa do Google Maps no rodapé já apareceu, mais de uma
 * vez em produção, renderizado minúsculo e ancorado no canto superior
 * esquerdo do card, com o resto do card vazio — especialmente no
 * mobile. A CAIXA do iframe sempre mede o tamanho certo (CSS
 * `width: 100%` + altura fixa); o problema é o DOCUMENTO interno do
 * Google Maps (cross-origin) travando o próprio tamanho de render no
 * momento do load. Ver comentário em FooterMap.tsx para a causa raiz e
 * a correção (IntersectionObserver + ResizeObserver antes de montar o
 * iframe).
 *
 * Este teste cobre as duas formas como o bug já se manifestou:
 * 1. A caixa do iframe em si vem menor que o esperado (layout quebrado).
 * 2. A caixa vem do tamanho certo, mas o conteúdo renderizado dentro
 *    dela não preenche os cantos (indicando que o mapa interno ficou
 *    pequeno/ancorado, deixando a maior parte do card "vazia" visualmente).
 *
 * A checagem (2) não consegue ler o DOM do iframe (cross-origin), então
 * usa uma heurística de pixels: tira um screenshot só da área do
 * iframe e compara a variância de cor nos 4 cantos. Um mapa real
 * (ruas, parques, água) tem muita variação de cor em qualquer canto;
 * um canto "vazio" (fundo liso do card ou do body do iframe) tem
 * variância próxima de zero.
 */

const BASE_URL = process.env.E2E_SMOKE_BASE_URL ?? "http://localhost:8080";
const CORNER_SIZE = 40;
// Calibrado a partir de capturas reais do mapa renderizando corretamente:
// cantos sobre áreas de rodovia/aeroporto (bem menos coloridas que ruas
// densas) ainda mostram variância ~27–65. Um canto de fato "vazio" (bug:
// fundo liso do card ou do body do iframe) fica bem abaixo disso, perto de
// 0–12. Por isso os limites aqui são deliberadamente conservadores: servem
// para pegar o bug real (mapa minúsculo/ancorado), não para exigir que
// qualquer endereço específico tenha ruas visualmente densas nos 4 cantos.
const MIN_AVG_CORNER_VARIANCE = 20; // média dos 4 cantos; mapa real passa bem acima
const EMPTY_CORNER_VARIANCE = 12; // abaixo disso o canto está de fato liso/vazio

function cornerVariance(png: PNG, x0: number, y0: number, size: number): number {
  const samples: number[] = [];
  for (let y = y0; y < y0 + size && y < png.height; y++) {
    for (let x = x0; x < x0 + size && x < png.width; x++) {
      const idx = (png.width * y + x) << 2;
      const r = png.data[idx];
      const g = png.data[idx + 1];
      const b = png.data[idx + 2];
      samples.push(0.299 * r + 0.587 * g + 0.114 * b);
    }
  }
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  const variance = samples.reduce((a, v) => a + (v - mean) ** 2, 0) / samples.length;
  return Math.sqrt(variance);
}

test.describe("mapa do rodapé (footer map)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("iframe do mapa ocupa a largura do card e renderiza conteúdo nos 4 cantos", async ({
    page,
  }) => {
    await page.goto(`${BASE_URL}/`, { waitUntil: "load" });

    // O <iframe> só é montado no DOM depois que o IntersectionObserver do
    // FooterMap dispara (ver comentário no componente). O wrapper, porém,
    // sempre existe — rolamos ATÉ ELE primeiro para disparar o observer,
    // e só então esperamos o iframe aparecer.
    const wrapperScrollTarget = page.locator("[class*='footer-map_wrapper']");
    await wrapperScrollTarget.scrollIntoViewIfNeeded();

    const iframe = page.locator("iframe[title*='Localização da Paróquia']");
    await iframe.waitFor({ state: "attached", timeout: 10_000 });
    await iframe.scrollIntoViewIfNeeded();

    // Dá tempo para o IntersectionObserver/ResizeObserver do FooterMap
    // montarem o iframe e para o Google Maps carregar os tiles.
    await page.waitForTimeout(3_000);
    await expect(iframe).toBeVisible();

    const wrapper = page.locator("[class*='footer-map_wrapper']");
    const wrapperBox = await wrapper.boundingBox();
    const iframeBox = await iframe.boundingBox();

    expect(wrapperBox, "wrapper do mapa não encontrado no layout").not.toBeNull();
    expect(iframeBox, "iframe do mapa não encontrado no layout").not.toBeNull();

    // (1) A caixa do iframe precisa ocupar a largura do card (regressão
    // de layout: iframe colapsado/pequeno).
    expect(
      iframeBox!.width,
      `iframe do mapa está com ${iframeBox!.width}px de largura, esperado próximo de ${wrapperBox!.width}px`
    ).toBeGreaterThan(wrapperBox!.width * 0.9);
    expect(iframeBox!.height).toBeGreaterThan(300);

    // (2) O conteúdo renderizado dentro do iframe precisa preencher os
    // cantos (regressão de render: mapa interno pequeno/mal posicionado).
    const shot = await iframe.screenshot();
    const png = PNG.sync.read(shot);

    const corners = {
      "superior-esquerdo": cornerVariance(png, 0, 0, CORNER_SIZE),
      "superior-direito": cornerVariance(png, png.width - CORNER_SIZE, 0, CORNER_SIZE),
      "inferior-esquerdo": cornerVariance(png, 0, png.height - CORNER_SIZE, CORNER_SIZE),
      "inferior-direito": cornerVariance(
        png,
        png.width - CORNER_SIZE,
        png.height - CORNER_SIZE,
        CORNER_SIZE
      ),
    };

    // Mapas reais sempre têm variação de cor na maioria dos cantos, mas um
    // zoom/endereço específico pode cair sobre uma área naturalmente "lisa"
    // (ex.: trecho de rodovia/pátio sem muitas ruas) em UM dos 4 cantos sem
    // que isso signifique o bug (mapa pequeno/ancorado). Por isso exigimos
    // que a MÉDIA dos cantos esteja bem acima do limite, e que no máximo 1
    // dos 4 cantos fique abaixo dele — se 2+ cantos vierem vazios, é sinal
    // forte do bug real (mapa pequeno, ancorado num canto só).
    const variances = Object.values(corners);
    const avgVariance = variances.reduce((a, v) => a + v, 0) / variances.length;
    const emptyCorners = Object.entries(corners).filter(([, v]) => v < EMPTY_CORNER_VARIANCE);

    expect(
      avgVariance,
      `variância média dos 4 cantos do mapa é ${avgVariance.toFixed(1)}, esperado >= ${MIN_AVG_CORNER_VARIANCE} — mapa provavelmente renderizou pequeno/deslocado`
    ).toBeGreaterThanOrEqual(MIN_AVG_CORNER_VARIANCE);

    expect(
      emptyCorners.length,
      `mais de 1 canto do mapa parece vazio (${emptyCorners.map(([n, v]) => `${n}: ${v.toFixed(1)}`).join(", ")}) — mapa provavelmente renderizou pequeno/ancorado num canto só`
    ).toBeLessThanOrEqual(1);
  });
});
