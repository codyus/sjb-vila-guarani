import { getMenu } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import ContactInfo from "@/components/contact-info/ContactInfo";

/**
 * Componente de servidor que busca os dados de contato (endereço, telefone,
 * whatsapp, redes sociais) via /api/menu — já são a fonte de verdade desses
 * campos no back-end. Isolado para poder ficar em <Suspense>.
 */
export default async function ContatoView() {
  const menu = await getMenu();

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <ContactInfo menu={menu} />
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
