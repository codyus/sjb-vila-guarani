import Script from "next/script";

/**
 * Google Tag Manager — mesmo container (GTM-TFFTXJV) usado no site
 * original (saojoaobatistavilaguarani.com.br), confirmado no HTML da
 * home antiga. Mantém a continuidade do histórico de analytics/pixels
 * já configurados dentro desse container no painel do Google.
 *
 * O ID vem de env var para poder ser trocado sem rebuild de código caso
 * a paróquia decida migrar para um container próprio no futuro.
 */
const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-TFFTXJV";

export function GoogleTagManagerScript() {
  // strategy="lazyOnload" adia o carregamento do GTM para depois da página
  // ficar interativa (ou durante o tempo ocioso do navegador), em vez de
  // "afterInteractive". O GTM/gtag não é crítico para o primeiro paint nem
  // para interatividade do usuário, então isso reduz o Total Blocking Time
  // no Lighthouse mobile sem impactar a coleta de analytics (ele ainda
  // carrega, só que mais tarde no ciclo de vida da página).
  return (
    <Script id="gtm-script" strategy="lazyOnload">
      {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
      new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
      j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
      'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
      })(window,document,'script','dataLayer','${GTM_ID}');`}
    </Script>
  );
}

export function GoogleTagManagerNoscript() {
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
        title="Google Tag Manager"
      />
    </noscript>
  );
}
