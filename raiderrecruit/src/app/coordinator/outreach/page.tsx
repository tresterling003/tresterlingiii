import { Suspense } from "react";
import { CollegeOutreachAdmin } from "@/components/admin/college-outreach";

export const metadata = { title: "Send to Colleges" };

export default function Page() {
  return <Suspense><CollegeOutreachAdmin /></Suspense>;
}
