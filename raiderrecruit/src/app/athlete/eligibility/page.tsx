import { ModulePreview } from "@/components/modules/module-preview";
import { EligibilityPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "Eligibility" };

export default function Page() {
  return (
    <ModulePreview moduleId="eligibility" previewTitle="Your status">
      <EligibilityPreview />
    </ModulePreview>
  );
}
