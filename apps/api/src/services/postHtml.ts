const ALLOWED_TAGS = new Set([
  "P",
  "BR",
  "STRONG",
  "B",
  "EM",
  "I",
  "U",
  "S",
  "H2",
  "H3",
  "UL",
  "OL",
  "LI",
  "BLOCKQUOTE",
  "A",
  "IMG",
]);

/** Remove markup que não é permitido antes de renderizar HTML vindo do admin. */
export function sanitizePostHtml(input: string): string {
  return input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?([a-z0-9-]+)(?:\s[^>]*)?>/gi, (whole, rawTag: string) => {
      const tag = rawTag.toUpperCase();
      if (!ALLOWED_TAGS.has(tag)) return "";
      if (whole.startsWith(`</${rawTag}`)) return `</${rawTag.toLowerCase()}>`;

      const attrs = Array.from(whole.matchAll(/([a-zA-Z_:][\w:.-]*)\s*=\s*(["'])(.*?)\2/g))
        .map((match) => ({ name: match[1].toLowerCase(), value: match[3] }))
        .filter(({ name, value }) => {
          if (name.startsWith("on") || name === "style") return false;
          if (["href", "src"].includes(name) && /^(?:javascript|data):/i.test(value.trim())) return false;
          return tag === "A"
            ? ["href", "target", "rel"].includes(name)
            : tag === "IMG"
              ? ["src", "alt", "width", "height"].includes(name)
              : false;
        })
        .map(({ name, value }) => `${name}="${escapeAttribute(value)}"`)
        .join(" ");

      return `<${rawTag.toLowerCase()}${attrs ? ` ${attrs}` : ""}>`;
    });
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function plainTextToPostHtml(text: string): string {
  return text
    .split(/\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("");
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
