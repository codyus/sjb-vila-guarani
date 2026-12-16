import Image from "next/image";
import Link from "next/link";
import { getMenu } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PageBanner from "@/components/page-banner/PageBanner";
import BreadcrumbSchema from "@/components/structured-data/BreadcrumbSchema";
import BazarSolidarioCtaLinks from "./BazarSolidarioCtaLinks";
import styles from "./bazar-solidario.module.css";

/**
 * Foto da equipe/atividade do Bazar Solidário, migrada do site antigo
 * (wp-content/uploads/2024/02/WhatsApp-Image-2024-02-19-at-13.22.46.jpeg em
 * saojoaobatistavilaguarani.com.br) e re-hospedada no bucket de mídia
 * próprio via o mesmo pipeline de conversão para WebP usado por
 * apps/api/src/services/mediaStorage.ts (uploadAdminImage), para não
 * depender mais do domínio legado. Crédito original: Texto e Imagens —
 * PASCOM.
 */
const BAZAR_IMAGE_URL =
  "https://storage.googleapis.com/paroquia-sbj-vila-guarani-media/bazar-solidario/dcc74031-ed62-42c6-a296-18b59ebba94c.webp";

/**
 * Página estática institucional do Bazar Solidário, migrada do site antigo
 * (saojoaobatistavilaguarani.com.br/bazar-solidario/ e
 * /projeto-bazar-solidario/ — as duas páginas eram complementares: uma
 * anunciava a reabertura e a outra descrevia o projeto). Não existe
 * coleção Firestore nem rota admin dedicada para este conteúdo (ao
 * contrário de Sacramentos/Pastorais), então segue o padrão mais simples
 * de Contato: header/footer vindos de /api/menu e o restante do conteúdo
 * como componente estático, sem busca em API própria.
 */
export default async function BazarSolidarioView() {
  const menu = await getMenu();
  const whatsappDigits = menu.topBar.whatsapp.replace(/\D/g, "");
  const whatsappHref = `https://wa.me/55${whatsappDigits}`;

  const breadcrumbs = [
    { name: "Home", item: "/" },
    { name: "Bazar Solidário", item: "/bazar-solidario" },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <SiteHeader menu={menu} />
      <main>
        <PageBanner
          eyebrow="Ação social"
          title="Bazar Solidário"
          subtitle="Roupas, sapatos, objetos e móveis doados à Paróquia, organizados e disponibilizados para quem precisar."
          showPattern
        />
        <div className={styles.intro}>
          <p>
            O Bazar Solidário é um trabalho de triagem e organização que
            disponibiliza a toda a comunidade roupas, sapatos, objetos e
            móveis doados à Paróquia. Mais do que &ldquo;vender&rdquo;, a
            equipe deseja acolher e ajudar cada pessoa em suas necessidades
            materiais, sociais e espirituais — tudo isso com muito entusiasmo
            e dedicação.
          </p>
        </div>
        <div className={styles.highlight}>
          <div className={styles.highlightImage}>
            <Image
              src={BAZAR_IMAGE_URL}
              alt="Equipe do Bazar Solidário organizando doações na Paróquia São João Batista da Vila Guarani"
              width={640}
              height={480}
              sizes="(max-width: 640px) 100vw, 640px"
            />
          </div>
          <div className={styles.highlightText}>
            <h2>Partilha, acolhida e evangelização</h2>
            <p>
              O Bazar Solidário recomeçou as atividades com muita alegria e
              dedicação da equipe. Toda a Paróquia agradece esse precioso
              trabalho de partilha, acolhida e evangelização.
            </p>
            <p className={styles.credit}>Texto e imagens originais: Pascom</p>
          </div>
        </div>
        <div className={styles.cta}>
          <div className={styles.ctaBox}>
            <h2>Onde e quando</h2>
            <p>
              O Bazar Solidário funciona nas dependências da Paróquia, em{" "}
              {menu.topBar.address}. Os horários de funcionamento e as datas
              de abertura podem variar: confirme com a secretaria paroquial
              pelo telefone ou WhatsApp abaixo antes de visitar ou doar itens.
            </p>
            <BazarSolidarioCtaLinks
              whatsappHref={whatsappHref}
              whatsappLabel={menu.topBar.whatsapp}
              phoneHref={`tel:${menu.topBar.phone.replace(/\D/g, "")}`}
              phoneLabel={menu.topBar.phone}
            />
          </div>
        </div>
        <p className={styles.relatedLinks}>
          Quer se envolver em outras frentes da nossa comunidade? Conheça
          nossas <Link href="/pastorais">Pastorais e Movimentos</Link> ou
          confira os horários da <Link href="/missa-presencial">Missa
          Presencial</Link>.
        </p>
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
