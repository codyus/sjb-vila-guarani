import { getMenu, getPastorais } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PastoralCard from "@/components/pastoral-card/PastoralCard";
import styles from "./pastorais.module.css";

/**
 * Componente de servidor que busca a lista de pastorais na API própria e
 * monta a página. Isolado para poder ficar em <Suspense> com skeleton
 * visível em app/pastorais/page.tsx.
 */
export default async function PastoraisView() {
  const [menu, pastorais] = await Promise.all([getMenu(), getPastorais()]);

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <h1 className={styles.pageTitle}>Pastorais</h1>
        {pastorais.map((pastoral) => (
          <PastoralCard key={pastoral.id} pastoral={pastoral} />
        ))}
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
