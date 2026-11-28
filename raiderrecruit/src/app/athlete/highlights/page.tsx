import { ModulePreview } from "@/components/modules/module-preview";
import { HighlightPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "Highlight Lab" };

export default function Page() {
  return (
    <ModulePreview moduleId="highlight-lab" previewTitle="Position guides">
      <HighlightPreview />
    </ModulePreview>
  );
}
