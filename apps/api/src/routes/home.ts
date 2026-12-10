import { Router } from "express";
import { getHome } from "../data/repository";
import { listAllHomeBanners } from "../data/bannersRepository";
import { listAllHomeCarousels } from "../data/carouselsRepository";
import {
  fallbackAboutPriests,
  fallbackHomeHero,
  getAboutPriests,
  getHomeHero,
  type AboutPriests,
  type HomeHero,
} from "../data/siteConfig";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";

const router = Router();

router.get("/", async (_req, res) => {
  const home = getHome();

  let hero: HomeHero;
  try {
    const savedHero = await getHomeHero();
    hero = savedHero
      ? { ...savedHero, featured: savedHero.featured ?? true }
      : fallbackHomeHero(home.headings);
  } catch (error) {
    // Nunca deixa o site público fora do ar por um problema no
    // Firestore (ex: documento ainda não existe, ou erro transitório).
    console.error("Falha ao buscar siteConfig/homeHero, usando fallback:", error);
    hero = fallbackHomeHero(home.headings);
  }

  let configuredBanners: Awaited<ReturnType<typeof listAllHomeBanners>> = [];
  try {
    configuredBanners = await listAllHomeBanners();
  } catch (error) {
    console.error("Falha ao buscar banners administráveis, usando fallback:", error);
  }
  const banners = configuredBanners.length > 0
    ? configuredBanners.filter((banner) => !banner.hidden)
    : home.banners
        .slice()
        .sort((a, b) => a.order - b.order)
        .map((banner) => ({
          id: banner.id,
          order: banner.order,
          image: toMediaUrl(banner.localPath),
        }));

  let configuredCarousels: Awaited<ReturnType<typeof listAllHomeCarousels>> = [];
  try {
    configuredCarousels = await listAllHomeCarousels();
  } catch (error) {
    console.error("Falha ao buscar carrosséis administráveis, usando fallback:", error);
  }

  const carousels = configuredCarousels.length > 0
    ? configuredCarousels
        .filter((c) => !c.hidden && c.images.filter((image) => !image.hidden).length >= 3)
        .map((c) => ({
          id: c.id,
          title: c.title,
          subtitle: c.subtitle,
          images: c.images
            .filter((image) => !image.hidden)
            .sort((a, b) => a.order - b.order)
            .map((image) => image.url),
        }))
    : home.carousels.map((carousel) => ({
        id: carousel.id,
        title: carousel.title ?? "",
        subtitle: carousel.subtitle ?? "",
        images: toMediaUrls(carousel.localPaths ?? carousel.images ?? []),
      }));

  let sobrePadres: AboutPriests;
  try {
    sobrePadres = (await getAboutPriests()) ?? fallbackAboutPriests(home.headings, home.paragraphs);
  } catch (error) {
    console.error("Falha ao buscar siteConfig/sobrePadres, usando fallback:", error);
    sobrePadres = fallbackAboutPriests(home.headings, home.paragraphs);
  }
  res.json({
    id: home.id,
    hero,
    banners: banners.map((banner) => ({
      id: banner.id,
      order: banner.order,
      image: "image" in banner ? banner.image : null,
    })),
    carousels,
    headings: home.headings,
    paragraphs: home.paragraphs,
    sobrePadres,
    horarioMissas: home.horarioMissas,
  });
});

export default router;
