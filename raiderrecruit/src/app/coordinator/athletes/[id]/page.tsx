import { Suspense } from "react";
import { AthleteDetail } from "@/components/admin/athlete-detail";
import { LoadingScreen } from "@/components/ui/misc";

export const metadata = { title: "Athlete" };

export default async function Page({ params }: PageProps<"/coordinator/athletes/[id]">) {
  const { id } = await params;
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AthleteDetail athleteId={id} />
    </Suspense>
  );
}
