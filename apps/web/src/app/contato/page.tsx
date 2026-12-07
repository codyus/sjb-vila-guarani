import { Suspense } from "react";
import ContatoView from "./ContatoView";
import PageSkeleton from "@/components/page-skeleton/PageSkeleton";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ContatoView />
    </Suspense>
  );
}
