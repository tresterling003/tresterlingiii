import { Suspense } from "react";
import { EmailCenter } from "@/components/email/email-center";
import { LoadingScreen } from "@/components/ui/misc";

export const metadata = { title: "Email Center" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <EmailCenter />
    </Suspense>
  );
}
