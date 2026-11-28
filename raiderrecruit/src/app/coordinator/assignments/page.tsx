import { ModulePreview } from "@/components/modules/module-preview";
import { AssignmentsPreview } from "@/components/modules/admin-previews";

export const metadata = { title: "Assignments" };

export default function Page() {
  return (
    <ModulePreview moduleId="admin-assignments" previewTitle="Current assignments" previewNote="Demo assignments with live completion rates. Creating and editing assignments arrives in Phase 2.">
      <AssignmentsPreview />
    </ModulePreview>
  );
}
