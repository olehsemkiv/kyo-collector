import { Suspense } from "react";
import { TemplateSkeleton } from "@/components/templates/templates-skeleton";
import { NewTemplateContent } from "./new-template-content";

export default function NewTemplatePage() {
  return (
    <Suspense fallback={<TemplateSkeleton />}>
      <NewTemplateContent />
    </Suspense>
  );
}
