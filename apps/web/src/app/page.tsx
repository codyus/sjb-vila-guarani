import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import HomeView from "./HomeView";

export const metadata: Metadata = {
  ...pageMetadata("/", {
    title: "Início | Paróquia São João Batista da Vila Guarani",
  }),
};
export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <HomeView />;
}
