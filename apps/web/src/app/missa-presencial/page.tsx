import { Suspense } from "react";
import MissaPresencialView from "./MissaPresencialView";
import PageSkeleton from "@/components/page-skeleton/PageSkeleton";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MissaPresencialView />
    </Suspense>
  );
}
