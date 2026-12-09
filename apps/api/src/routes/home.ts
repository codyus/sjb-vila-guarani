import { Router } from "express";
import { getHome } from "../data/repository";
import { fallbackHomeHero, getHomeHero, type HomeHero } from "../data/siteConfig";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";

const router = Router();

router.get("/", async (_req, res) => {
  const home = getHome();

  let hero: HomeHero;
  try {
    hero = (await getHomeHero()) ?? fallbackHomeHero(home.headings);
  } catch (error) {
    // Nunca deixa o site público fora do ar por um problema no
    // Firestore (ex: documento ainda não existe, ou erro transitório).
    console.error("Falha ao buscar siteConfig/homeHero, usando fallback:", error);
    hero = fallbackHomeHero(home.headings);
  }

  res.json({
    id: home.id,
    hero,
    banners: home.banners
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((banner) => ({
        id: banner.id,
        order: banner.order,
        image: toMediaUrl(banner.localPath),
      })),
    carousels: home.carousels.map((carousel) => ({
      id: carousel.id,
      images: toMediaUrls(carousel.localPaths ?? []),
    })),
    headings: home.headings,
    paragraphs: home.paragraphs,
    horarioMissas: home.horarioMissas,
  });
});

export default router;
