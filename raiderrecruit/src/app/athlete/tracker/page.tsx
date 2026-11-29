import { Suspense } from "react";
import { SchoolsView } from "@/components/athlete/schools";
import { LoadingScreen } from "@/components/ui/misc";

export const metadata = { title: "Schools" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SchoolsView />
    </Suspense>
  );
}
