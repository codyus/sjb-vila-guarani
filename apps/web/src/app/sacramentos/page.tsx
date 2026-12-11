import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import SacramentosView from "./SacramentosView";

export const metadata: Metadata = {
  ...pageMetadata("/sacramentos", {
    title: "Sacramentos | Paróquia São João Batista da Vila Guarani",
    description:
      "Batismo, Primeira Eucaristia, Crisma, Matrimônio e Confissão: o que é cada sacramento, documentos geralmente exigidos e como se inscrever na Paróquia São João Batista da Vila Guarani.",
  }),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <SacramentosView />;
}
