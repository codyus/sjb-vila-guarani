import type { Metadata } from "next";
import { siteDescription, siteName, siteUrl } from "@/lib/seo";
import { Montserrat, Open_Sans, Playfair_Display } from "next/font/google";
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

const openSans = Open_Sans({
  subsets: ["latin"],
  variable: "--font-open-sans",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Início | Paróquia São João Batista da Vila Guarani",
  description: siteDescription,
  openGraph: {
    type: "website",
    url: siteUrl,
    title: "Início | Paróquia São João Batista da Vila Guarani",
    description: siteDescription,
    siteName,
  },
  twitter: {
    card: "summary",
    title: "Início | Paróquia São João Batista da Vila Guarani",
    description: siteDescription,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={`${montserrat.variable} ${openSans.variable} ${playfairDisplay.variable}`}
    >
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
