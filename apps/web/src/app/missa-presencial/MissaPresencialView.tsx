import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import MassSchedule from "@/components/mass-schedule/MassSchedule";
import ChristmasHighlight from "@/components/christmas-highlight/ChristmasHighlight";
import BreadcrumbSchema from "@/components/structured-data/BreadcrumbSchema";
import EventSchema from "@/components/structured-data/EventSchema";

export default async function MissaPresencialView() {
  const [menu, home, missaPresencial] = await Promise.all([
    getMenu(),
    getHome(),
    getMissaPresencial(),
  ]);

  const breadcrumbs = [
    { name: "Home", item: "/" },
    { name: "Missa Presencial", item: "/missa-presencial" },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <EventSchema
        schedule={home.horarioMissas?.schedule ?? []}
        menu={menu}
        pathname="/missa-presencial"
      />
      <SiteHeader menu={menu} />
      <main>
        <MassSchedule
          title={missaPresencial.title}
          description={missaPresencial.body}
          schedule={home.horarioMissas?.schedule ?? []}
          headingLevel="h1"
        >
          <ChristmasHighlight />
        </MassSchedule>
        <PhotoCarousel images={missaPresencial.images} />
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
