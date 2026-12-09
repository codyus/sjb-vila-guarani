import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import { mapHomeContent } from "@/lib/mapHomeContent";
import { mediaUrl } from "@/lib/media";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PageHero from "@/components/page-hero/PageHero";
import heroStyles from "@/components/page-hero/page-hero.module.css";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import ParishIntro from "@/components/parish-intro/ParishIntro";
import PriestsSection from "@/components/priests-section/PriestsSection";
import MassSchedule from "@/components/mass-schedule/MassSchedule";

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
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");
  const whatsappHref = `https://wa.me/55${whatsappDigits}`;

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <PageHero
          imageUrl={mediaUrl("contato/fachada-igreja.jpg")}
          imageAlt="Fachada da Paróquia São João Batista da Vila Guarani"
          eyebrow="Paróquia São João Batista — Vila Guarani"
          title="Uma comunidade de fé, acolhimento e esperança"
        >
          <a href="#horarios" className={heroStyles.ctaPrimary}>
            Ver horários de missa
          </a>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className={heroStyles.ctaSecondary}
          >
            Falar no WhatsApp
          </a>
        </PageHero>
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
          imageUrl={mediaUrl("home/padres-sjb-v2.jpg")}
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
