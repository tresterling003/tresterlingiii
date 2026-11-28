import { ModulePreview } from "@/components/modules/module-preview";
import { PipelinePreview } from "@/components/modules/admin-previews";

export const metadata = { title: "Recruiting Pipeline" };

export default function Page() {
  return (
    <ModulePreview moduleId="admin-pipeline" previewTitle="Program pipeline" previewNote="Live totals from demo data. Filters, alerts and drill-down arrive in Phase 3.">
      <PipelinePreview />
    </ModulePreview>
  );
}
