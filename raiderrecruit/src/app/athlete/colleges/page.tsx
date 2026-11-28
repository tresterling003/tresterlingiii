import { ModulePreview } from "@/components/modules/module-preview";
import { CollegeFinderPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "College Finder" };

export default function Page() {
  return (
    <ModulePreview moduleId="college-finder" previewTitle="Preview">
      <CollegeFinderPreview />
    </ModulePreview>
  );
}
