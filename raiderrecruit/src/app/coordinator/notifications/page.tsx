import { ModulePreview } from "@/components/modules/module-preview";
import { NotificationCenterAdmin } from "@/components/modules/admin-previews";

export const metadata = { title: "Notification Center" };

export default function Page() {
  return (
    <ModulePreview moduleId="admin-notifications" previewTitle="Inbox and composer" previewNote="Your inbox works today. The composer shows targeting and recipient preview; delivery is disabled until Phase 4.">
      <NotificationCenterAdmin />
    </ModulePreview>
  );
}
