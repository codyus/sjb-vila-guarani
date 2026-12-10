import { canonicalUrl } from "@/lib/seo";

export interface BreadcrumbItem {
  name: string;
  item: string;
}

export default function BreadcrumbSchema({ items }: { items: BreadcrumbItem[] }) {

  const schema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": items.map((item, index) => ({
      "@type": "ListItem",
      "position": index + 1,
      "name": item.name,
      "item": item.item.startsWith("http") ? item.item : canonicalUrl(item.item)
    }))
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
    />
  );
}
