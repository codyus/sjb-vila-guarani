import { Router } from "express";
import { getHome } from "../data/repository";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";

const router = Router();

router.get("/", (_req, res) => {
  const home = getHome();

  res.json({
    id: home.id,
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
