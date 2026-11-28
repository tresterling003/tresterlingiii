import { ModulePreview } from "@/components/modules/module-preview";
import { CampPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "Camp Finder" };

export default function Page() {
  return (
    <ModulePreview moduleId="camp-finder" previewTitle="Sample listings">
      <CampPreview />
    </ModulePreview>
  );
}
