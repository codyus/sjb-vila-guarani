import { PostDetail } from "@/lib/types";
import { mediaUrl } from "@/lib/media";

import { canonicalUrl, siteUrl } from "@/lib/seo";

export default function NewsArticleSchema({ post }: { post: PostDetail }) {

  const schema = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": post.title,
    "url": canonicalUrl(`/acontece-na-paroquia/${post.slug}`),
    "image": post.images.length > 0 
      ? post.images.map(img => mediaUrl(img)) 
      : [mediaUrl("site/logo-sjb-header.jpg")],
    "datePublished": post.dateISO || new Date().toISOString(),
    "dateModified": post.dateISO || new Date().toISOString(),
    "author": {
      "@type": "Organization",
      "name": "Paróquia São João Batista da Vila Guarani",
      "url": siteUrl
    },
    "publisher": {
      "@type": "Organization",
      "name": "Paróquia São João Batista da Vila Guarani",
      "logo": {
        "@type": "ImageObject",
        "url": mediaUrl("site/logo-sjb-header.jpg")
      }
    },
    "description": post.contentText ? post.contentText.substring(0, 160).trim() : post.title
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
    />
  );
}
