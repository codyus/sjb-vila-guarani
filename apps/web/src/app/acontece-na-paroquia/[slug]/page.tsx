import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getMenu, getPostBySlug } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PostGallery from "@/components/post-gallery/PostGallery";
import PostHero from "@/components/post-gallery/PostHero";
import PostPhotoGrid from "@/components/post-gallery/PostPhotoGrid";
import Lightbox from "@/components/post-gallery/Lightbox";
import RelatedPosts from "@/components/related-posts/RelatedPosts";
import PostShare from "@/components/post-share/PostShare";
import NewsArticleSchema from "@/components/structured-data/NewsArticleSchema";
import BreadcrumbSchema from "@/components/structured-data/BreadcrumbSchema";
import { mediaUrl } from "@/lib/media";
import { pageMetadata, canonicalUrl, siteName } from "@/lib/seo";
import styles from "./post-detail.module.css";

export const dynamic = "force-dynamic";

interface PageProps {
  params: { slug: string };
  searchParams: { preview?: string };
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const result = await getPostBySlug(params.slug, searchParams.preview);
  const post = "redirect" in result ? null : result;

  const title = post
    ? `${post.title} | Acontece na Paróquia | Paróquia São João Batista da Vila Guarani`
    : "Acontece na Paróquia | Paróquia São João Batista da Vila Guarani";

  const description = post?.contentText?.substring(0, 160).trim() ?? "";

  return {
    ...pageMetadata(`/acontece-na-paroquia/${params.slug}`, {
      title,
      image: post?.images[0] ?? mediaUrl("site/logo-sjb-header.jpg"),
      description,
    }),
    title,
    openGraph: {
      type: "article",
      url: canonicalUrl(`/acontece-na-paroquia/${params.slug}`),
      title,
      description,
      siteName,
      images: [post?.images[0] ?? mediaUrl("site/logo-sjb-header.jpg")],
      publishedTime: post?.dateISO ?? undefined,
    },
  };
}

export default async function Page({ params, searchParams }: PageProps) {
  const [menu, result] = await Promise.all([getMenu(), getPostBySlug(params.slug, searchParams.preview)]);

  // Slug antigo (a notícia foi renomeada no admin): redirect permanente e
  // amigável de SEO para a URL atual, em vez de 404.
  if ("redirect" in result) {
    redirect(`/acontece-na-paroquia/${result.slug}`);
  }
  const post = result;

  if (!post) {
    notFound();
  }

  // O carrossel/galeria secundário (fotos remanescentes) entra depois do
  // primeiro parágrafo não vazio do conteúdo, e só aparece quando o post
  // tem mais de 1 foto (a primeira já é usada no hero full-bleed).
  const hasSecondaryGallery = post.images.length > 1;

  const breadcrumbs = [
    { name: "Home", item: "/" },
    { name: "Acontece na Paróquia", item: "/acontece-na-paroquia" },
    { name: post.title, item: `/acontece-na-paroquia/${post.slug}` },
  ];

  return (
    <>
      <NewsArticleSchema post={post} />
      <BreadcrumbSchema items={breadcrumbs} />
      <SiteHeader menu={menu} />
      <main>
        <PostGallery images={post.images}>
          <PostHero title={post.title} />
          <article className={`${styles.article} h-entry`}>
            <span className={`${styles.date} dt-published`}>
              {post.dateText}
              {post.dateRelative && <> · {post.dateRelative}</>}
            </span>
            {post.images.length === 0 && (
              <>
                <Link href="/acontece-na-paroquia" className={styles.backLink}>
                  Acontece na Paróquia
                </Link>
                <h1 className={`${styles.title} p-name`}>{post.title}</h1>
              </>
            )}
            {post.author && (
              <p className={`${styles.author} p-author`}>
                Por <span className="p-name">{post.author}</span>
              </p>
            )}
            <PostShare title={post.title} url={canonicalUrl(`/acontece-na-paroquia/${post.slug}`)} />
            <div className={`${styles.content} e-content`}>
              <div dangerouslySetInnerHTML={{ __html: post.contentHtml }} />
              {hasSecondaryGallery && <PostPhotoGrid />}
            </div>
            <RelatedPosts posts={post.relatedPosts} />
          </article>
          <Lightbox />
        </PostGallery>
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
