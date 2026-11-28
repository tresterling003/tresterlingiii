import { ModulePreview } from "@/components/modules/module-preview";
import { EmailPreview } from "@/components/modules/athlete-previews";

export const metadata = { title: "Email Center" };

export default function Page() {
  return (
    <ModulePreview moduleId="email-center" previewTitle="Preview">
      <EmailPreview />
    </ModulePreview>
  );
}
