import type { Metadata } from "next";
import { mediaUrl } from "@/lib/media";

// Production custom domain. NEXT_PUBLIC_SITE_URL/SITE_URL take precedence when
// set (see getSiteUrl below); this is only the last-resort fallback and must
// stay the public custom domain, not the internal App Hosting URL.
const productionSiteUrl = "https://saojoaobatistavilaguarani.com.br";
export const siteName = "Paróquia São João Batista da Vila Guarani";
export const siteDescription =
  "Site da Paróquia São João Batista da Vila Guarani: missas, pastorais e notícias.";

const localHostnamePattern = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|::1)$/i;

export function normalizeSiteOrigin(value: string | undefined): string | null {
  if (!value?.trim()) {
    return null;
  }

  try {
    const url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol) || localHostnamePattern.test(url.hostname)) {
      return null;
    }

    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}

function getSiteUrl(): string {
  return (
    normalizeSiteOrigin(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeSiteOrigin(process.env.SITE_URL) ??
    productionSiteUrl
  );
}

export const siteUrl = getSiteUrl();

export function canonicalUrl(pathname: string): string {
  const cleanPath = pathname.split(/[?#]/, 1)[0] || "/";
  const normalizedPath = cleanPath === "/" ? "/" : `/${cleanPath.replace(/^\/+|\/+$/g, "")}`;

  return new URL(normalizedPath, `${siteUrl}/`).toString();
}

interface PageMetadataOptions {
  title: string;
  description?: string;
  image?: string;
}

export function pageMetadata(pathname: string, options?: PageMetadataOptions): Metadata {
  const title = options?.title ?? siteName;
  const description = options?.description ?? siteDescription;
  // Fallback para og:image/twitter:image: sem isso, páginas que não
  // passam "image" explicitamente (ex.: home) ficam sem preview ao
  // compartilhar em redes sociais/WhatsApp.
  const image = options?.image ?? mediaUrl("site/logo-sjb-header.jpg");
  const openGraph = {
    type: "website" as const,
    url: canonicalUrl(pathname),
    title,
    description,
    siteName,
    images: [{ url: image, alt: title }],
  };

  return {
    title,
    alternates: { canonical: canonicalUrl(pathname) },
    description,
    openGraph,
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
