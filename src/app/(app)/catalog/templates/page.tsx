import { Suspense } from "react";
import { TemplatesSkeleton } from "@/components/templates/templates-skeleton";
import { CatalogTemplatesContent } from "./catalog-templates-content";

export default function CatalogTemplatesPage() {
  return (
    <Suspense fallback={<TemplatesSkeleton />}>
      <CatalogTemplatesContent />
    </Suspense>
  );
}
