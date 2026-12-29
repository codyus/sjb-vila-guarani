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
        // Alexandre, 21/12/2026) e depois para /missas (pedido do
        // Alexandre, 29/12/2026). Redirect permanente preserva SEO/links
        // externos já indexados.
        source: "/missa-presencial",
        destination: "/missas",
        permanent: true,
      },
      {
        source: "/missa",
        destination: "/missas",
        permanent: true,
      },
    ];
  },
  images: {
    // Dados da API continuam vindo só do back-end próprio (nunca do
    // domínio antigo saojoaobatistavilaguarani.com.br). Mídia (fotos,
    // logos) vem de um bucket público dedicado no Google Cloud Storage
    // (ver apps/web/src/lib/media.ts).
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
    // O otimizador nativo do Next (`/_next/image`) é desabilitado por
    // design pelo adapter do Firebase App Hosting em produção (retorna
    // 404 sempre — não é bug do repo, ver issue #154). Em vez de depender
    // dele, as imagens já são pré-otimizadas na origem: uploads novos do
    // admin passam por `uploadAdminImage` (conversão para WebP + mini via
    // sharp) e o histórico já existente no bucket é reprocessado pelo
    // script `apps/api/scripts/optimize_existing_media.ts`. Com
    // `unoptimized: true`, o <Image> do Next serve a `src` direto, sem
    // tentar (e falhar) passar pelo otimizador em produção.
    unoptimized: true,
  },
};

module.exports = nextConfig;
