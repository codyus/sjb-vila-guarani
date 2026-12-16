import type { MetadataRoute } from "next";
import { getPosts } from "@/lib/api";
import { canonicalUrl } from "@/lib/seo";

const staticRoutes = [
  "/",
  "/missa-presencial",
  "/pastorais",
  "/sacramentos",
  "/acontece-na-paroquia",
  "/bazar-solidario",
  "/contato",
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Build-time fallback: static routes have no per-page publish/edit date,
  // so use the current build/deploy time to guarantee lastModified is never
  // undefined (was previously omitted entirely, leaving these 7 URLs with
  // no <lastmod> in the generated sitemap.xml).
  const buildDate = new Date();

  const staticEntries = staticRoutes.map((pathname) => ({
    url: canonicalUrl(pathname),
    lastModified: buildDate,
    changeFrequency: pathname === "/" ? ("weekly" as const) : ("monthly" as const),
    priority: pathname === "/" ? 1 : 0.7,
  }));

  try {
    const posts = await getPosts();
    return [
      ...staticEntries,
      ...posts.map((post) => ({
        url: canonicalUrl(`/acontece-na-paroquia/${post.slug}`),
        // post.dateISO is `string | null`; fall back to build date so a
        // post without a publish date doesn't drop its lastmod either.
        lastModified: post.dateISO ?? buildDate,
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
    ];
  } catch {
    return staticEntries;
  }
}
