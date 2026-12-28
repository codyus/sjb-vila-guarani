import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import { mapHomeContent } from "@/lib/mapHomeContent";
import { mediaUrl } from "@/lib/media";
import { siteName } from "@/lib/seo";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PageHero from "@/components/page-hero/PageHero";
import heroStyles from "@/components/page-hero/page-hero.module.css";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import ParishIntro from "@/components/parish-intro/ParishIntro";
import PriestsSection from "@/components/priests-section/PriestsSection";
import MassSchedule from "@/components/mass-schedule/MassSchedule";
import BannerSlider from "@/components/banner-slider/BannerSlider";
import MassScheduleExtras from "@/components/mass-schedule-extras/MassScheduleExtras";
import OrganizationSchema from "@/components/structured-data/OrganizationSchema";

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
  const hero = home.hero;
  const visibleCtas = hero.ctas
    .filter((cta) => !cta.hidden)
    .slice()
    .sort((a, b) => a.order - b.order);

  // Mesmo card "Horário da Secretaria" usado em /missa, com os mesmos
  // textos e espaçamentos (pedido do Alexandre, 28/12/2026).
  const secretariaGroup = missaPresencial.groups
    ?.filter((group) => !group.hidden)
    .find((group) => group.id === "horario-secretaria");

  return (
    <>
      <OrganizationSchema menu={menu} />
      <SiteHeader menu={menu} />
      <main>
        {hero.featured && (
          <PageHero
            imageUrl={mediaUrl("contato/fachada-igreja.jpg")}
            imageAlt="Fachada da Paróquia São João Batista da Vila Guarani"
            imagePosition="church"
            eyebrow={hero.subtitle}
            // O H1 da home é sempre o nome oficial da paróquia (regra de
            // SEO/acessibilidade: 1 H1 por página, com o nome da entidade).
            // Antes usávamos hero.title, cujo fallback vinha de
            // home.headings[0] ("Nossa paróquia") — mesmo texto do H2 da
            // seção ParishIntro logo abaixo, duplicado. hero.title (campo
            // editável em /admin/home-hero) deixa de alimentar o H1; o
            // eyebrow/summary do hero continuam editáveis pelo admin.
            title={siteName}
            summary={hero.summary}
          >
            {visibleCtas.map((cta, index) => (
              <a
                key={`${cta.label}-${cta.order}`}
                href={cta.href}
                className={index === 0 ? heroStyles.ctaPrimary : heroStyles.ctaSecondary}
              >
                {cta.label}
              </a>
            ))}
          </PageHero>
        )}
        <ParishIntro title={content.intro.title} paragraphs={[content.intro.text]} />
        {/* Título fixo: "Sobre o Pároco" substitui o conteúdo editável
            (content.priests.title / home.sobrePadres.title), a pedido
            explícito do usuário na reordenação da home de 21/12/2026. */}
        <PriestsSection
          title="Sobre o Pároco"
          subtitle={content.priests.subtitle}
          bio={content.priests.bio}
          imageUrl={home.sobrePadres?.imageUrl.startsWith("http") ? home.sobrePadres.imageUrl : mediaUrl(home.sobrePadres?.imageUrl ?? "home/padres-sjb.jpg")}
        />
        <MassSchedule
          title={missaPresencial.title}
          description={missaPresencial.body}
          schedule={home.horarioMissas?.schedule ?? []}
        >
          <MassScheduleExtras secretariaGroup={secretariaGroup} />
        </MassSchedule>
        {/* Carrossel de banners movido para depois de "Missa" (issue #139,
            pedido do Alexandre 24/12/2026): ordem final = Hero, Nossa
            paróquia, Sobre o Pároco, Missa, carrossel de banners, Festa do
            Padroeiro, rodapé. */}
        <BannerSlider banners={home.banners} />
        {home.carousels.map((carousel, index) => (
          <PhotoCarousel
            key={carousel.id}
            title={carousel.title || (index === 0 ? content.gallery.title : undefined)}
            subtitle={carousel.subtitle || undefined}
            eventDates={index === 0 ? content.gallery.eventDates : undefined}
            images={carousel.images}
          />
        ))}
      </main>
      <SiteFooter menu={menu} copyright={content.footer.copyright} />
    </>
  );
}
