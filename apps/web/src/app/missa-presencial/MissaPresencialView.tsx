import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import MassSchedule from "@/components/mass-schedule/MassSchedule";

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
        <MassSchedule
          title={missaPresencial.title}
          description={missaPresencial.body}
          schedule={home.horarioMissas?.schedule ?? []}
        />
        <PhotoCarousel images={missaPresencial.images} />
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
