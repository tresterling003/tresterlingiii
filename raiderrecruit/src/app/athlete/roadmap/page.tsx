import { ModulePreview } from "@/components/modules/module-preview";
import { RoadmapPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "My Roadmap" };

export default function Page() {
  return (
    <ModulePreview moduleId="roadmap" previewTitle="Your roadmap at a glance" previewNote="Real milestones for every grade. Your progress shown here is demonstration data; interactive tasks arrive in Phase 2.">
      <RoadmapPreview />
    </ModulePreview>
  );
}
