import MissaPresencialView from "./MissaPresencialView";

export const dynamic = "force-dynamic";

export default function Page() {
  // Sem <Suspense>: ver comentário em app/pastorais/page.tsx.
  return <MissaPresencialView />;
}
