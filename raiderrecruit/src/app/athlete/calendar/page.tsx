import { ModulePreview } from "@/components/modules/module-preview";
import { CalendarPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "Calendar" };

export default function Page() {
  return (
    <ModulePreview moduleId="calendar" previewTitle="Upcoming (agenda preview)">
      <CalendarPreview />
    </ModulePreview>
  );
}
