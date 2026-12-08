import { notFound } from "next/navigation";
import { getMenu, getPostBySlug } from "@/lib/api";
import SiteHeader from "@/components/site-header/SiteHeader";
import SiteFooter from "@/components/site-footer/SiteFooter";
import PostGallery from "@/components/post-gallery/PostGallery";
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

  return (
    <>
      <SiteHeader menu={menu} />
      <main>
        <article className={styles.article}>
          <PostGallery images={post.images} />
          <span className={styles.date}>
            {post.dateText}
            {post.dateRelative && <> · {post.dateRelative}</>}
          </span>
          <h1 className={styles.title}>{post.title}</h1>
          {post.author && <p className={styles.author}>Por {post.author}</p>}
          <div className={styles.content}>
            {post.contentText
              .split("\n")
              .filter((paragraph) => paragraph.trim().length > 0)
              .map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
          </div>
          <RelatedPosts posts={post.relatedPosts} />
        </article>
      </main>
      <SiteFooter menu={menu} />
    </>
  );
}
