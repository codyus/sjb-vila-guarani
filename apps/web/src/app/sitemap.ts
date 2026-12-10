import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/seo";

const routes = ["/", "/missa-presencial", "/pastorais", "/acontece-na-paroquia", "/contato"];

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.map((path) => ({
    url: canonicalUrl(path),
    changeFrequency: path === "/" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
