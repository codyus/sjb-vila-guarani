import Link from "next/link";
import { getHome, getMenu, getMissaPresencial } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import MassSchedule from "@/components/mass-schedule/MassSchedule";
import MassScheduleExtras from "@/components/mass-schedule-extras/MassScheduleExtras";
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
    { name: "Missas", item: "/missas" },
  ];

  const visibleGroups =
    missaPresencial.groups
      ?.filter((group) => !group.hidden && group.id !== "horarios-das-missas")
      .sort((a, b) => a.order - b.order) ?? [];

  // "Horário da Secretaria" fica dentro da própria seção escura de horários,
  // como um card lateral com a largura das duas colunas somadas — não mais
  // uma seção branca separada (feedback do Alexandre, dez/2026).
  const secretariaGroup = visibleGroups.find((group) => group.id === "horario-secretaria");
  const otherGroups = visibleGroups.filter((group) => group.id !== "horario-secretaria");

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <EventSchema
        schedule={home.horarioMissas?.schedule ?? []}
        menu={menu}
        pathname="/missas"
      />
      <SiteHeader menu={menu} />
      <main>
        <MassSchedule
          title={missaPresencial.title}
          description={missaPresencial.body}
          schedule={home.horarioMissas?.schedule ?? []}
          headingLevel="h1"
        >
          <MassScheduleExtras secretariaGroup={secretariaGroup} />
          <p className={styles.relatedLinks}>
            Quer se preparar para receber um sacramento? Veja{" "}
            <Link href="/sacramentos">Batismo, Primeira Eucaristia, Crisma,
            Matrimônio e Confissão</Link>. Para conhecer os grupos e serviços da
            nossa comunidade, visite também{" "}
            <Link href="/pastorais">Pastorais e Movimentos</Link>.
          </p>
        </MassSchedule>
        {otherGroups.map((group) => (
          <section key={group.id} className={styles.extraInfoBlock}>
            <h2>{group.title}</h2>
            {group.subtitle && <p className={styles.extraInfoSubtitle}>{group.subtitle}</p>}
            {/* eslint-disable-next-line react/no-danger */}
            <div dangerouslySetInnerHTML={{ __html: group.contentHtml }} />
          </section>
        ))}
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
