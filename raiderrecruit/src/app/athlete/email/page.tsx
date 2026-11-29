import { Suspense } from "react";
import { AthleteEmail } from "@/components/athlete/email";
import { LoadingScreen } from "@/components/ui/misc";

export const metadata = { title: "Email" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <AthleteEmail />
    </Suspense>
  );
}
