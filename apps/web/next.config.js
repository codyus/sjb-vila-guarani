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
