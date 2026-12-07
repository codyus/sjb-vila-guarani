import { Suspense } from "react";
import AconteceNaParoquiaView from "./AconteceNaParoquiaView";
import PageSkeleton from "@/components/page-skeleton/PageSkeleton";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AconteceNaParoquiaView />
    </Suspense>
  );
}
