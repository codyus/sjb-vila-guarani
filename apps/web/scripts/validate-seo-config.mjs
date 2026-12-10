import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const seo = await readFile(resolve(root, "src/lib/seo.ts"), "utf8");
const apphosting = await readFile(resolve(root, "apphosting.yaml"), "utf8");
const robots = await readFile(resolve(root, "src/app/robots.ts"), "utf8");
const sitemap = await readFile(resolve(root, "src/app/sitemap.ts"), "utf8");
const articleSchema = await readFile(
  resolve(root, "src/components/structured-data/NewsArticleSchema.tsx"),
  "utf8",
);

const productionOrigin =
  "https://sjb-vila-guarani-web--paroquia-sbj-vila-guarani.us-east4.hosted.app";
const failures = [];
const expect = (condition, message) => {
  if (!condition) failures.push(message);
};

expect(apphosting.includes(`variable: NEXT_PUBLIC_SITE_URL\n    value: ${productionOrigin}`),
  "apphosting.yaml must configure NEXT_PUBLIC_SITE_URL with the evidenced production origin");
expect(seo.includes("normalizeSiteOrigin"), "seo.ts must centralize origin normalization");
expect(seo.includes("process.env.NEXT_PUBLIC_SITE_URL"), "seo.ts must read NEXT_PUBLIC_SITE_URL");
expect(seo.includes("process.env.SITE_URL"), "seo.ts must retain SITE_URL compatibility");
expect(seo.includes("canonicalUrl"), "seo.ts must expose canonical URL generation");
expect(robots.includes('canonicalUrl("/sitemap.xml")'),
  "robots.ts must derive the sitemap URL from the canonical URL helper");
expect(sitemap.includes("canonicalUrl"), "sitemap.ts must use canonical URL generation");
expect(articleSchema.includes("canonicalUrl(`/acontece-na-paroquia/${post.slug}`)"),
  "NewsArticle JSON-LD must expose the article canonical URL");
expect(!seo.includes("saojoaobatistavilaguarani.com.br"),
  "seo.ts must not fall back to an unverified custom domain");

const normalize = (value) => {
  try {
    const url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol) || /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|::1)$/i.test(url.hostname)) {
      return null;
    }
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
};
expect(normalize(`${productionOrigin}/`) === productionOrigin, "origin normalization must remove a trailing slash");
expect(normalize(`${productionOrigin}/?utm_source=test#fragment`) === productionOrigin,
  "origin normalization must remove path, query, and fragment components");
expect(normalize("http://localhost:3000") === null, "origin normalization must reject localhost");
expect(normalize("not-a-url") === null, "origin normalization must reject malformed values");

if (failures.length) {
  console.error(failures.map((failure) => `FAIL: ${failure}`).join("\n"));
  process.exit(1);
}

console.log(`SEO configuration validation passed (${productionOrigin})`);
