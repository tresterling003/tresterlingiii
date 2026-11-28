import { ModulePreview } from "@/components/modules/module-preview";
import { ResourcesPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "Resources" };

export default function Page() {
  return (
    <ModulePreview moduleId="resources" previewTitle="Planned library">
      <ResourcesPreview />
    </ModulePreview>
  );
}
