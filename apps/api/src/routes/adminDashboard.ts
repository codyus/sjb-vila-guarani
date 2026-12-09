/**
 * GET /api/admin/dashboard-stats — KPIs agregados para a tela inicial
 * do painel administrativo (ver issue "montar uma tela de KPIs").
 * Combina fontes já existentes (posts, pastorais, banners da home,
 * Cloud Logging, GA4) numa única resposta; cada bloco é resolvido de
 * forma independente e nunca derruba os outros em caso de falha (ex.:
 * GA4 ainda sem acesso liberado para a service account).
 */
import { Router } from "express";
import { Logging } from "@google-cloud/logging";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { getBlogPosts, getHome } from "../data/repository";
import { listAllCustomPosts } from "../data/customPosts";
import { listAllPastorais } from "../data/pastoraisRepository";
import { listAllHomeBanners } from "../data/bannersRepository";
import { listAllHomeCarousels } from "../data/carouselsRepository";
import { formatLegacyDate } from "../utils/dateFormat";
import { getNavigationStats } from "../services/gaStats";

const router = Router();

const logging = new Logging({
  projectId: process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani",
});

const ERROR_WINDOW_DAYS = 30;

async function countErrorsLastDays(days: number): Promise<number | null> {
  try {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const [projectId] = await logging.auth
      .getProjectId()
      .then((id) => [id])
      .catch(() => [process.env.FIREBASE_PROJECT_ID ?? "paroquia-sbj-vila-guarani"]);
    const filter = `logName="projects/${projectId}/logs/run.googleapis.com%2Fstderr" AND severity>=ERROR AND timestamp>="${since}"`;
    const [entries] = await logging.getEntries({ filter, pageSize: 1000 });
    return entries.length;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Falha ao contar erros no Cloud Logging:", error);
    return null;
  }
}

async function lastPostTimestamp(): Promise<number | null> {
  const legacy = getBlogPosts();
  const custom = await listAllCustomPosts();

  const legacyTimestamps = legacy
    .map((p) => formatLegacyDate(p.dateText).dateISO)
    .filter((iso): iso is string => iso !== null)
    .map((iso) => new Date(iso).getTime());
  const customTimestamps = custom.map((p) => new Date(p.dateISO).getTime());

  const all = [...legacyTimestamps, ...customTimestamps].filter((ms) => !Number.isNaN(ms));
  if (all.length === 0) return null;
  return Math.max(...all);
}

router.get("/", requireAuth, requireAdmin, async (_req, res) => {
  const [lastPostMs, pastorais, homeBanners, homeCarousels, errorsLast30Days, navigationStats] = await Promise.all([
    lastPostTimestamp(),
    listAllPastorais(),
    listAllHomeBanners(),
    listAllHomeCarousels(),
    countErrorsLastDays(ERROR_WINDOW_DAYS),
    getNavigationStats(30),
  ]);
  const home = getHome();
  const configuredBannerImages = homeBanners.filter((banner) => !banner.hidden).length;
  const legacyBannerImages = home.banners.length;

  const configuredCarouselImages = homeCarousels
    .filter((c) => !c.hidden)
    .reduce((total, c) => total + c.images.length, 0);
  const legacyCarouselImages = home.carousels.reduce((total, carousel) => total + (carousel.localPaths?.length ?? 0), 0);

  const homeImagesCount = (homeBanners.length > 0 ? configuredBannerImages : legacyBannerImages) +
    (homeCarousels.length > 0 ? configuredCarouselImages : legacyCarouselImages);

  const daysSinceLastPost = lastPostMs === null ? null : Math.floor((Date.now() - lastPostMs) / (24 * 60 * 60 * 1000));

  res.json({
    lastPostAt: lastPostMs === null ? null : new Date(lastPostMs).toISOString(),
    daysSinceLastPost,
    pastoraisCount: pastorais.length,
    pastoraisVisibleCount: pastorais.filter((p) => !p.hidden).length,
    homeImagesCount,
    carouselImagesCount: homeCarousels.length > 0 ? configuredCarouselImages : legacyCarouselImages,
    errorsLast30Days,
    errorsWindowDays: ERROR_WINDOW_DAYS,
    navigationStats,
  });
});

export default router;
