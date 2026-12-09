"use client";

import { useState } from "react";
import styles from "./post-share.module.css";

interface PostShareProps {
  title: string;
}

export default function PostShare({ title }: PostShareProps) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={styles.wrapper}>
      <button type="button" className={styles.button} onClick={share}>
        {copied ? "Link copiado" : "Compartilhar notícia"}
      </button>
    </div>
  );
}
