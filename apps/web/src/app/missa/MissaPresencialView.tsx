import Link from "next/link";
import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import MassSchedule from "@/components/mass-schedule/MassSchedule";
import ChristmasHighlight from "@/components/christmas-highlight/ChristmasHighlight";
import BreadcrumbSchema from "@/components/structured-data/BreadcrumbSchema";
import styles from "./missa.module.css";
import EventSchema from "@/components/structured-data/EventSchema";

export default async function MissaPresencialView() {
  const [menu, home, missaPresencial] = await Promise.all([
    getMenu(),
    getHome(),
    getMissaPresencial(),
  ]);

  const breadcrumbs = [
    { name: "Home", item: "/" },
    { name: "Missa", item: "/missa" },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <EventSchema
        schedule={home.horarioMissas?.schedule ?? []}
        menu={menu}
        pathname="/missa"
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
        {missaPresencial.groups
          ?.filter((group) => !group.hidden && group.id !== "horarios-das-missas")
          .sort((a, b) => a.order - b.order)
          .map((group) => (
            <section key={group.id} className={styles.extraInfoBlock}>
              <h2>{group.title}</h2>
              {group.subtitle && <p className={styles.extraInfoSubtitle}>{group.subtitle}</p>}
              {/* eslint-disable-next-line react/no-danger */}
              <div dangerouslySetInnerHTML={{ __html: group.contentHtml }} />
            </section>
          ))}
        <PhotoCarousel images={missaPresencial.images} />
        <p className={styles.relatedLinks}>
          Quer se preparar para receber um sacramento? Veja{" "}
          <Link href="/sacramentos">Batismo, Primeira Eucaristia, Crisma,
          Matrimônio e Confissão</Link>. Para conhecer os grupos e serviços da
          nossa comunidade, visite também{" "}
          <Link href="/pastorais">Pastorais e Movimentos</Link>.
        </p>
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
