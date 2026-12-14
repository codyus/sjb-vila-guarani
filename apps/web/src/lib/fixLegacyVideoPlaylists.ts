/**
 * Conteúdo migrado do WordPress legado usa o shortcode `[playlist]` para
 * vídeos: o HTML exportado traz uma tag `<video>` vazia (sem `src`/`<source>`)
 * e a URL real do arquivo só existe dentro de um
 * `<script type="application/json" class="wp-playlist-script">` (mais um
 * `<noscript>` de fallback). No WordPress isso funcionava porque o próprio JS
 * do tema lia esse JSON em tempo de execução e injetava o `<source>` no
 * `<video>`. Aqui o HTML é renderizado via `dangerouslySetInnerHTML`, que
 * nunca executa `<script>` injetado — então o vídeo fica para sempre sem
 * fonte, mesmo com o arquivo .mp4 íntegro e acessível.
 *
 * Esta função normaliza esse padrão antes da renderização: localiza cada
 * bloco `<video>…</video>` + `wp-playlist-next`/`wp-playlist-prev` +
 * `<noscript>` + `wp-playlist-script`, extrai a primeira faixa do JSON e
 * injeta um `<source>` de verdade dentro do `<video>`, preservando os demais
 * atributos (width/height/controls/preload) já existentes na tag original.
 *
 * Tags `<video>` que já têm `<source>` (outro padrão do WordPress,
 * `wp-video-shortcode`) não são tocadas — o regex só casa quando o `<video>`
 * está vazio e é seguido exatamente por esse bloco de playlist.
 */

const PLAYLIST_VIDEO_PATTERN =
  /<video([^>]*)>\s*<\/video>\s*<div\s+class="wp-playlist-next"[^>]*>\s*<\/div>\s*<div\s+class="wp-playlist-prev"[^>]*>\s*<\/div>\s*<noscript>[\s\S]*?<\/noscript>\s*<script[^>]*class="wp-playlist-script"[^>]*>([\s\S]*?)<\/script>/gi;

interface WpPlaylistTrack {
  src?: string;
  type?: string;
}

interface WpPlaylistJson {
  tracks?: WpPlaylistTrack[];
}

export function fixLegacyVideoPlaylists(html: string): string {
  if (!html || !html.includes("wp-playlist-script")) {
    return html;
  }

  return html.replace(PLAYLIST_VIDEO_PATTERN, (match, videoAttrs: string, scriptJson: string) => {
    let parsed: WpPlaylistJson;
    try {
      parsed = JSON.parse(scriptJson);
    } catch {
      // JSON malformado: mantém o HTML original em vez de quebrar o post.
      return match;
    }

    const track = parsed.tracks?.[0];
    if (!track?.src) {
      return match;
    }

    const src = track.src.replace(/^http:\/\//i, "https://");
    const type = track.type ?? "video/mp4";

    return `<video${videoAttrs}><source src="${src}" type="${type}"></video>`;
  });
}
