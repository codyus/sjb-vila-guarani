import type { Metadata } from "next";

const productionSiteUrl = "https://saojoaobatistavilaguarani.com.br";

function getSiteUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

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

export function pageMetadata(pathname: string): Pick<Metadata, "alternates"> {
  return {
    alternates: {
      canonical: canonicalUrl(pathname),
    },
  };
}
