import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { TemplateSkeleton } from "@/components/templates/templates-skeleton";
import { NewTemplateContent } from "./new-template-content";

export const metadata: Metadata = { title: PAGE_TITLES.newTemplate };

export default function NewTemplatePage(props: PageProps<"/templates/new">) {
  return (
    <Suspense fallback={<TemplateSkeleton />}>
      <NewTemplateContent searchParams={props.searchParams} />
    </Suspense>
  );
}
