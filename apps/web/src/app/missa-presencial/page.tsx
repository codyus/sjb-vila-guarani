import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import MissaPresencialView from "./MissaPresencialView";

export const metadata: Metadata = {
  ...pageMetadata("/missa-presencial", {
    title: "Missa Presencial | Paróquia São João Batista da Vila Guarani",
  }),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <MissaPresencialView />;
}
