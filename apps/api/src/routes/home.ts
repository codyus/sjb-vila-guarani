import { Router } from "express";
import { getHome, type HorarioMissas } from "../data/repository";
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
import { getMissaPresencialConfig } from "../data/missaPresencialRepository";
import { htmlToScheduleLines } from "../services/scheduleHtml";
import { toMediaUrl, toMediaUrls } from "../utils/mediaUrl";

const SCHEDULE_GROUP_ID = "horarios-das-missas";

/**
 * O horário de missas exibido na home e na página de missa presencial
 * precisa refletir o que foi editado no admin (/admin/missa-presencial),
 * não o texto estático legado (data/extracted.json). Antes desta correção
 * os dois nunca eram sincronizados: o admin salvava em
 * siteConfig/missaPresencial, mas a home continuava lendo apenas o
 * arquivo estático, deixando a página pública desatualizada. Convertemos
 * o HTML do grupo "Horários das missas" para o mesmo formato de linhas
 * que os boxes de MassSchedule sempre esperaram, então os boxes (CSS,
 * estrutura) não mudam — só a fonte do conteúdo.
 */
async function resolveHorarioMissas(fallback: HorarioMissas): Promise<HorarioMissas> {
  try {
    const config = await getMissaPresencialConfig();
    const group = config.groups.find((g) => g.id === SCHEDULE_GROUP_ID && !g.hidden);
    if (!group) {
      return fallback;
    }
    const schedule = htmlToScheduleLines(group.contentHtml);
    if (schedule.length === 0) {
      return fallback;
    }
    return { title: group.title || fallback.title, schedule };
  } catch (error) {
    console.error("Falha ao buscar horário de missas administrável, usando legado:", error);
    return fallback;
  }
}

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
  const horarioMissas = await resolveHorarioMissas(home.horarioMissas);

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
    horarioMissas,
  });
});

export default router;
