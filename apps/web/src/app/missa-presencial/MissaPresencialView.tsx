import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import ParishIntro from "@/components/parish-intro/ParishIntro";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import MassSchedule from "@/components/mass-schedule/MassSchedule";

/**
 * Componente de servidor que busca o conteúdo de Missa Presencial na API
 * própria e monta a página. Isolado para poder ficar em <Suspense> com
 * skeleton visível em app/missa-presencial/page.tsx.
 */
export default async function MissaPresencialView() {
  const [menu, home, missaPresencial] = await Promise.all([
    getMenu(),
    getHome(),
    getMissaPresencial(),
  ]);

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <ParishIntro title={missaPresencial.title} paragraphs={[missaPresencial.body]} />
        <MassSchedule
          title={home.horarioMissas?.title}
          schedule={home.horarioMissas?.schedule ?? []}
        />
        <PhotoCarousel images={missaPresencial.images} />
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
