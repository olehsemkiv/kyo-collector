import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { TemplatesSkeleton } from "@/components/templates/templates-skeleton";
import { CatalogTemplatesContent } from "./catalog-templates-content";

export const metadata: Metadata = { title: PAGE_TITLES.catalogTemplates };

export default function CatalogTemplatesPage() {
  return (
    <Suspense fallback={<TemplatesSkeleton />}>
      <CatalogTemplatesContent />
    </Suspense>
  );
}
