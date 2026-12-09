import { getMenu, getPastorais } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PageBanner from "@/components/page-banner/PageBanner";
import PastoraisLayout from "./PastoraisLayout";
import BreadcrumbSchema from "@/components/structured-data/BreadcrumbSchema";

/**
 * Componente de servidor que busca a lista de pastorais na API própria e
 * monta a página. Isolado para poder ficar em <Suspense> com skeleton
 * visível em app/pastorais/page.tsx. O menu lateral com scroll fica em
 * PastoraisLayout (client component).
 */
export default async function PastoraisView() {
  const [menu, pastorais] = await Promise.all([getMenu(), getPastorais()]);

  const breadcrumbs = [
    { name: "Home", item: "/" },
    { name: "Pastorais", item: "/pastorais" },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <SiteHeader menu={menu} />
      <main>
        <PageBanner
          eyebrow="Vida comunitária"
          title="Pastorais e Movimentos"
          subtitle="Cada pastoral é um jeito diferente de viver e servir a nossa fé. Encontre a sua e faça parte."
          backgroundImage="/images/pastorais-comunidade.jpg"
          backgroundAlt="Comunidade reunida na igreja durante uma celebração"
          showPattern={false}
        />
        <PastoraisLayout pastorais={pastorais} />
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
