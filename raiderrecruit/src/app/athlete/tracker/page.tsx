import { Suspense } from "react";
import { AthleteTracker } from "@/components/tracker/athlete-tracker";
import { LoadingScreen } from "@/components/ui/misc";

export const metadata = { title: "Recruiting Tracker" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AthleteTracker />
    </Suspense>
  );
}
