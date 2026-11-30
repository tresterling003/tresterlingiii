import { Suspense } from "react";
import { ProfileView } from "@/components/profile/profile-view";
import { LoadingScreen } from "@/components/ui/misc";

export const metadata = { title: "My Profile" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ProfileView />
    </Suspense>
  );
}
