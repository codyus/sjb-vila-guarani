import ContatoView from "./ContatoView";

export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <ContatoView />;
}
