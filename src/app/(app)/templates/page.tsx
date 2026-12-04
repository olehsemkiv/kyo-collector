import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { TemplatesSkeleton } from "@/components/templates/templates-skeleton";
import { TemplatesContent } from "./templates-content";

export const metadata: Metadata = { title: PAGE_TITLES.templates };

export default function TemplatesPage() {
  return (
    <Suspense fallback={<TemplatesSkeleton />}>
      <TemplatesContent />
    </Suspense>
  );
}
