import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import AconteceNaParoquiaView from "./AconteceNaParoquiaView";

export const metadata: Metadata = {
  ...pageMetadata("/acontece-na-paroquia", {
    title: "Acontece na Paróquia | Paróquia São João Batista da Vila Guarani",
  }),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <AconteceNaParoquiaView />;
}
