import { NotificationInbox } from "@/components/shell/notification-center";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Notifications" };

export default function Page() {
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Account" title="Notifications" description="Reminders, assignments, deadlines and announcements from your coordinator." />
      <NotificationInbox />
    </div>
  );
}
