import { Suspense } from "react";
import PastoraisView from "./PastoraisView";
import PageSkeleton from "@/components/page-skeleton/PageSkeleton";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PastoraisView />
    </Suspense>
  );
}
