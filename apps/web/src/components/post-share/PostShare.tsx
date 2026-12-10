"use client";

import { useEffect, useId, useRef, useState } from "react";
import SocialIcon from "@/components/social-icon/SocialIcon";
import styles from "./post-share.module.css";

interface PostShareProps {
  title: string;
  url: string;
}

interface SocialAction {
  label: string;
  icon: "facebook" | "x" | "linkedin" | "whatsapp";
  href: string;
}

export default function PostShare({ title, url }: PostShareProps) {
  const [open, setOpen] = useState(false);
  const [nativeShareAvailable, setNativeShareAvailable] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = `post-share-menu-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    setNativeShareAvailable(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    const firstAction = wrapperRef.current?.querySelector<HTMLElement>("[data-share-action]");
    firstAction?.focus();

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function shareWithDevice() {
    if (!nativeShareAvailable) return;

    try {
      await navigator.share({ title, url });
      setOpen(false);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setOpen(false);
    }
  }

  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  const socialActions: SocialAction[] = [
    {
      label: "Facebook",
      icon: "facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedTitle}`,
    },
    {
      label: "X (Twitter)",
      icon: "x",
      href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
    },
    {
      label: "LinkedIn",
      icon: "linkedin",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}&title=${encodedTitle}`,
    },
    {
      label: "WhatsApp",
      icon: "whatsapp",
      href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
    },
  ];

  return (
    <div ref={wrapperRef} className={styles.wrapper}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        onClick={() => setOpen((current) => !current)}
        aria-label="Compartilhar notícia"
        aria-expanded={open}
        aria-controls={menuId}
        title="Compartilhar notícia"
      >
        <SocialIcon name="share" size={20} />
        <span className={styles.visuallyHidden}>Compartilhar notícia</span>
      </button>

      {open && (
        <div id={menuId} className={styles.menu} role="menu" aria-label="Opções de compartilhamento">
          {nativeShareAvailable && (
            <button type="button" className={styles.menuAction} onClick={shareWithDevice} data-share-action role="menuitem">
              <SocialIcon name="share" size={18} />
              Compartilhar pelo dispositivo
            </button>
          )}
          {socialActions.map((action) => (
            <a
              key={action.label}
              href={action.href}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.menuAction}
              onClick={() => setOpen(false)}
              data-share-action
              role="menuitem"
            >
              <SocialIcon name={action.icon} size={18} />
              {action.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
