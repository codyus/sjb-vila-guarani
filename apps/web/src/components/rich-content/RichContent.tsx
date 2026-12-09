import styles from "./rich-content.module.css";

export default function RichContent({ html }: { html: string }) {
  if (!html.trim()) return null;
  return <div className={styles.content} dangerouslySetInnerHTML={{ __html: html }} />;
}
