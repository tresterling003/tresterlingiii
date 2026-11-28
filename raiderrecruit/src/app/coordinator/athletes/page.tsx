import { Suspense } from "react";
import { AthletesList } from "@/components/admin/athletes-list";
import { LoadingScreen } from "@/components/ui/misc";

export const metadata = { title: "Athletes" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AthletesList />
    </Suspense>
  );
}
