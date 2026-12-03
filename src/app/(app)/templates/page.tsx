import { Suspense } from "react";
import { TemplatesSkeleton } from "@/components/templates/templates-skeleton";
import { TemplatesContent } from "./templates-content";

export default function TemplatesPage() {
  return (
    <Suspense fallback={<TemplatesSkeleton />}>
      <TemplatesContent />
    </Suspense>
  );
}
