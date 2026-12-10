import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import PastoraisView from "./PastoraisView";

export const metadata: Metadata = {
  ...pageMetadata("/pastorais", {
    title: "Pastorais | Paróquia São João Batista da Vila Guarani",
  }),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: a View já é async e busca os dados antes de
  // renderizar. Isso é necessário para que notFound()/erros de fetch
  // decidam o status HTTP (404/500) ANTES do primeiro byte ser
  // enviado — com Suspense, o Next.js já teria mandado 200 junto
  // com o skeleton, e não dá mais para trocar o status depois.
  return <PastoraisView />;
}
