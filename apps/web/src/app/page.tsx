import { Suspense } from "react";
import HomeView from "./HomeView";
import HomeSkeleton from "@/components/home-skeleton/HomeSkeleton";

export default function Page() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeView />
    </Suspense>
  );
}
