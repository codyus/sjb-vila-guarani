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
  const staticEntries = staticRoutes.map((pathname) => ({
    url: canonicalUrl(pathname),
    changeFrequency: pathname === "/" ? ("weekly" as const) : ("monthly" as const),
    priority: pathname === "/" ? 1 : 0.7,
  }));

  try {
    const posts = await getPosts();
    return [
      ...staticEntries,
      ...posts.map((post) => ({
        url: canonicalUrl(`/acontece-na-paroquia/${post.slug}`),
        lastModified: post.dateISO,
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
    ];
  } catch {
    return staticEntries;
  }
}
