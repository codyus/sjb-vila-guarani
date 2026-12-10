import type { Metadata } from "next";

const productionSiteUrl = "https://saojoaobatistavilaguarani.com.br";
export const siteName = "Paróquia São João Batista da Vila Guarani";
export const siteDescription =
  "Site da Paróquia São João Batista da Vila Guarani: missas, pastorais e notícias.";

function getSiteUrl(): string {
  const configuredUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL)?.trim();

  if (!configuredUrl || /localhost|127\.0\.0\.1/i.test(configuredUrl)) {
    return productionSiteUrl;
  }

  return configuredUrl.replace(/\/$/, "");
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
