/** @type {import('next').NextConfig} */
const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const apiHost = new URL(apiUrl).hostname;
const apiPort = new URL(apiUrl).port || undefined;
const apiProtocol = new URL(apiUrl).protocol.replace(":", "");

const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    return [
      {
        // URL antiga /missa-presencial renomeada para /missa (pedido do
        // Alexandre, 21/12/2026). Redirect permanente preserva SEO/links
        // externos já indexados.
        source: "/missa-presencial",
        destination: "/missa",
        permanent: true,
      },
    ];
  },
  images: {
    // Dados da API continuam vindo só do back-end próprio (nunca do
    // domínio antigo saojoaobatistavilaguarani.com.br). Mídia (fotos,
    // logos) vem de um bucket público dedicado no Google Cloud Storage
    // (ver apps/web/src/lib/media.ts).
    //
    // unoptimized: true — o otimizador nativo do Next (`/_next/image`) é
    // desabilitado por design em produção no Firebase App Hosting (ver
    // issue #154: 404 sempre, comportamento documentado do adapter, não é
    // bug deste repo). Decisão (opção 2 da issue): não depender do
    // otimizador do Next em produção; a otimização acontece antes, no
    // pipeline de upload (`uploadAdminImage`, converte para WebP + gera
    // versão "mini") e no backfill do histórico
    // (`apps/api/scripts/optimize_existing_media.ts`). Com isso o Next
    // serve a `src` direto, sem passar pelo otimizador — elimina o 404.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: apiProtocol,
        hostname: apiHost,
        port: apiPort,
        pathname: "/media/**",
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
        pathname: "/paroquia-sbj-vila-guarani-media/**",
      },
    ],
  },
};

module.exports = nextConfig;
