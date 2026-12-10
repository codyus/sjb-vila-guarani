import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import ContatoView from "./ContatoView";

export const metadata: Metadata = {
  ...pageMetadata("/contato", {
    title: "Contato | Paróquia São João Batista da Vila Guarani",
  }),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <ContatoView />;
}
