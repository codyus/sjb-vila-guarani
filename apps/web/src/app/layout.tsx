import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";
import {
  GoogleTagManagerScript,
  GoogleTagManagerNoscript,
} from "@/components/analytics/GoogleTagManager";

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Paróquia São João Batista da Vila Guarani",
  description:
    "Site da Paróquia São João Batista da Vila Guarani: missas, pastorais e notícias.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={montserrat.variable}>
      <head>
        <GoogleTagManagerScript />
      </head>
      <body>
        <GoogleTagManagerNoscript />
        {children}
      </body>
    </html>
  );
}
