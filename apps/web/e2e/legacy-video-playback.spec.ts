import { test, expect } from "@playwright/test";

/**
 * Regressão: posts migrados do WordPress legado usavam o shortcode
 * `[playlist]`, que exporta uma tag `<video>` vazia + a URL real escondida
 * num `<script class="wp-playlist-script">` que só o JS do WordPress
 * executava. Via `dangerouslySetInnerHTML` esse script nunca roda, então o
 * vídeo renderizava sem fonte (ver fixLegacyVideoPlaylists.ts). Este teste
 * roda contra um ambiente real (preview ou produção, `E2E_BASE_URL`) e
 * confirma que o `<video>` da página recebe uma fonte de verdade — sem
 * precisar de credenciais de admin, pois o post é público.
 *
 * Rodar: E2E_BASE_URL="https://<preview-ou-producao>" npx playwright test
 * e2e/legacy-video-playback.spec.ts
 */

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:9191";

// Post confirmado com o padrão wp-playlist-script quebrado (ver diagnóstico).
const AFFECTED_SLUG =
  "o-grupo-apostolos-do-pao-na-producao-dos-saborosos-pao-de-sao-joaopao-de-calabresa-rosca-doce-e-pudins-para-o-dia-dos-pais";

test("vídeo legado migrado (wp-playlist) toca com fonte real, sem overflow mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseURL}/acontece-na-paroquia/${AFFECTED_SLUG}`, {
    waitUntil: "networkidle",
  });

  const video = page.locator("video").first();
  await expect(video).toBeVisible();

  const currentSrc = await video.evaluate((el: HTMLVideoElement) => el.currentSrc);
  expect(currentSrc, "o <video> deve ter uma fonte real extraída do wp-playlist-script").toMatch(
    /\.mp4(\?.*)?$/
  );

  // A correção de overflow mobile (PR #110) não pode voltar a quebrar: a
  // página não deve ficar mais larga que o viewport por causa do vídeo.
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const viewportWidth = page.viewportSize()?.width ?? 390;
  expect(scrollWidth).toBeLessThanOrEqual(viewportWidth);
});
