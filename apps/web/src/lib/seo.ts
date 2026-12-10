import type { Metadata } from "next";

// This is the Firebase App Hosting URL documented for production until a custom
// domain is configured and evidenced in deployment configuration.
const productionSiteUrl = "https://sjb-vila-guarani-web--paroquia-sbj-vila-guarani.us-east4.hosted.app";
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
  const image = options?.image;
  const openGraph = {
    type: "website" as const,
    url: canonicalUrl(pathname),
    title,
    description,
    siteName,
    ...(image ? { images: [{ url: image, alt: title }] } : {}),
  };

  return {
    alternates: { canonical: canonicalUrl(pathname) },
    description,
    openGraph,
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}
