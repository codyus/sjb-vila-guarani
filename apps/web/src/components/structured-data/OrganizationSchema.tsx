import { MenuData } from "@/lib/types";
import { mediaUrl } from "@/lib/media";

export default function OrganizationSchema({ menu }: { menu: MenuData }) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  const schema = {
    "@context": "https://schema.org",
    "@type": "Church",
    "name": "Paróquia São João Batista da Vila Guarani",
    "url": siteUrl,
    "logo": mediaUrl("site/logo-sjb-header.jpg"),
    "image": mediaUrl("contato/fachada-igreja.jpg"),
    "address": {
      "@type": "PostalAddress",
      "streetAddress": "Av. do Café, 688",
      "addressLocality": "Vila Guarani",
      "addressRegion": "SP",
      "postalCode": "04311-001",
      "addressCountry": "BR"
    },
    "geo": {
      "@type": "GeoCoordinates",
      "latitude": -23.632291,
      "longitude": -46.636125
    },
    "telephone": menu.topBar.phone,
    "sameAs": menu.social.map((s) => s.href).filter(Boolean)
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
    />
  );
}
