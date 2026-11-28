import { pageUser } from "@/lib/context";
import { todayIn } from "@/lib/dates";
import { Screen, TopBar } from "@/components/ui";
import { Photos } from "@/components/Photos";

export default async function PhotosPage() {
  const u = await pageUser();
  return (
    <Screen>
      <TopBar title="Photos" back="/progress" />
      <Photos today={todayIn(u.timezone)} />
    </Screen>
  );
}
