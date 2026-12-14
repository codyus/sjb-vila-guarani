import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import BazarSolidarioView from "./BazarSolidarioView";

export const metadata: Metadata = {
  ...pageMetadata("/bazar-solidario", {
    title: "Bazar Solidário | Paróquia São João Batista da Vila Guarani",
    description:
      "Conheça o Bazar Solidário da Paróquia São João Batista da Vila Guarani: triagem e venda de roupas, sapatos, objetos e móveis doados, com o objetivo de acolher e ajudar quem precisa.",
  }),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <BazarSolidarioView />;
}
