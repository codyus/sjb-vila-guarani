/** @type {import('next').NextConfig} */
const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const apiHost = new URL(apiUrl).hostname;
const apiPort = new URL(apiUrl).port || undefined;
const apiProtocol = new URL(apiUrl).protocol.replace(":", "");

const nextConfig = {
  reactStrictMode: true,
  images: {
    // Imagens servidas exclusivamente pelo back-end próprio (apps/api),
    // nunca pelo domínio antigo saojoaobatistavilaguarani.com.br.
    remotePatterns: [
      {
        protocol: apiProtocol,
        hostname: apiHost,
        port: apiPort,
        pathname: "/media/**",
      },
    ],
  },
};

module.exports = nextConfig;
