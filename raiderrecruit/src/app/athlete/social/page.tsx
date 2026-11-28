import { ModulePreview } from "@/components/modules/module-preview";
import { SocialPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "Social Media" };

export default function Page() {
  return (
    <ModulePreview moduleId="social" previewTitle="Generators">
      <SocialPreview />
    </ModulePreview>
  );
}
