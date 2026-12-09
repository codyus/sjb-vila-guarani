import { getMenu, getMissaPresencial } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PhotoCarousel from "@/components/photo-carousel/PhotoCarousel";
import RichContent from "@/components/rich-content/RichContent";
import styles from "./missa-presencial.module.css";

export default async function MissaPresencialView() {
  const [menu, missaPresencial] = await Promise.all([getMenu(), getMissaPresencial()]);
  const groups = missaPresencial.groups.filter((group) => !group.hidden).sort((a, b) => a.order - b.order);

  return (
    <>
      <SiteHeader menu={menu} />
      <main className={styles.main}>
        <header className={styles.header}>
          <h1>{missaPresencial.title}</h1>
          <RichContent html={missaPresencial.introHtml || missaPresencial.body} />
        </header>
        <section className={styles.groups} aria-label="Informações sobre as missas">
          {groups.map((group) => (
            <article className={styles.group} key={group.id}>
              <h2>{group.title}</h2>
              {group.subtitle ? <p className={styles.subtitle}>{group.subtitle}</p> : null}
              <RichContent html={group.contentHtml} />
            </article>
          ))}
        </section>
        <PhotoCarousel images={missaPresencial.images} />
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
