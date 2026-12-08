import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import { mapHomeContent } from "@/lib/mapHomeContent";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import BannerSlider from "@/components/banner-slider/BannerSlider";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import ParishIntro from "@/components/parish-intro/ParishIntro";
import PriestsSection from "@/components/priests-section/PriestsSection";
import MassSchedule from "@/components/mass-schedule/MassSchedule";

// Foto dos padres (data/media/home/padres-sjb.jpg), servida pelo back-end
// próprio — não existia no site original migrado, foi adicionada à parte.
const PRIESTS_IMAGE_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? process.env.API_URL ?? "http://localhost:4000";

/**
 * Componente de servidor que busca todos os dados da home na API própria
 * e monta a página. Fica isolado para poder ser envolvido em <Suspense>
 * com um skeleton visível em app/page.tsx.
 */
export default async function HomeView() {
  const [menu, home, missaPresencial] = await Promise.all([
    getMenu(),
    getHome(),
    getMissaPresencial(),
  ]);

  const content = mapHomeContent(home);

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <BannerSlider banners={home.banners} />
        <ParishIntro title={content.intro.title} paragraphs={[content.intro.text]} />
        {home.carousels.map((carousel, index) => (
          <PhotoCarousel
            key={carousel.id}
            title={index === 0 ? content.gallery.title : undefined}
            eventDates={index === 0 ? content.gallery.eventDates : undefined}
            images={carousel.images}
          />
        ))}
        <PriestsSection
          title={content.priests.title}
          subtitle={content.priests.names}
          bio={content.priests.bio}
          imageUrl={`${PRIESTS_IMAGE_BASE_URL}/media/home/padres-sjb.jpg`}
        />
        <MassSchedule
          title={home.horarioMissas?.title}
          schedule={home.horarioMissas?.schedule ?? []}
        />
        <ParishIntro paragraphs={[missaPresencial.body]} title={missaPresencial.title} />
      </main>
      <SiteFooter menu={menu} copyright={content.footer.copyright} />
    </>
  );
}
