import { ModulePreview } from "@/components/modules/module-preview";
import { AnnouncementsPreview } from "@/components/modules/admin-previews";

export const metadata = { title: "Announcements" };

export default function Page() {
  return (
    <ModulePreview moduleId="admin-announcements" previewTitle="Published announcements" previewNote="Demo announcements as athletes see them. Publishing and scheduling arrive in Phase 4.">
      <AnnouncementsPreview />
    </ModulePreview>
  );
}
