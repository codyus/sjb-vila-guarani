import { notFound } from "next/navigation";
import Link from "next/link";
import { getMenu, getPostBySlug } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PostGallery from "@/components/post-gallery/PostGallery";
import PostHero from "@/components/post-gallery/PostHero";
import PostPhotoGrid from "@/components/post-gallery/PostPhotoGrid";
import Lightbox from "@/components/post-gallery/Lightbox";
import RelatedPosts from "@/components/related-posts/RelatedPosts";
import styles from "./post-detail.module.css";

export const dynamic = "force-dynamic";

interface PageProps {
  params: { slug: string };
}

export default async function Page({ params }: PageProps) {
  const [menu, post] = await Promise.all([getMenu(), getPostBySlug(params.slug)]);

  if (!post) {
    notFound();
  }

  // O carrossel/galeria secundário (fotos remanescentes) entra depois do
  // primeiro parágrafo não vazio do conteúdo, e só aparece quando o post
  // tem mais de 1 foto (a primeira já é usada no hero full-bleed).
  const paragraphs = post.contentText.split("\n").filter((paragraph) => paragraph.trim().length > 0);
  const [firstParagraph, ...remainingParagraphs] = paragraphs;
  const hasSecondaryGallery = post.images.length > 1;

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <PostGallery images={post.images}>
          <PostHero title={post.title} />
          <article className={styles.article}>
            <span className={styles.date}>
              {post.dateText}
              {post.dateRelative && <> · {post.dateRelative}</>}
            </span>
            {post.images.length === 0 && (
              <>
                <Link href="/acontece-na-paroquia" className={styles.backLink}>
                  Acontece na Paróquia
                </Link>
                <h1 className={styles.title}>{post.title}</h1>
              </>
            )}
            {post.author && <p className={styles.author}>Por {post.author}</p>}
            <div className={styles.content}>
              {firstParagraph && <p>{firstParagraph}</p>}
              {hasSecondaryGallery && <PostPhotoGrid />}
              {remainingParagraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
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
