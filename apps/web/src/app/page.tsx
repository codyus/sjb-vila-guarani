import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import HomeView from "./HomeView";

export const metadata: Metadata = {
  // Sem "title" aqui: pageMetadata() já usa siteName como padrão quando
  // nenhum título é passado — a home deve mostrar só o nome da paróquia,
  // não "Início | ...".
  ...pageMetadata("/"),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <HomeView />;
}
