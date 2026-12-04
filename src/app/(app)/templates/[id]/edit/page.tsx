import type { Metadata } from "next";
import { templateMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { TemplateSkeleton } from "@/components/templates/templates-skeleton";
import { EditTemplateContent } from "./edit-template-content";

export function generateMetadata(props: PageProps<"/templates/[id]/edit">): Promise<Metadata> {
  return templateMetadata(props, true);
}

export default function EditTemplatePage(props: PageProps<"/templates/[id]/edit">) {
  return (
    <Suspense fallback={<TemplateSkeleton />}>
      <EditTemplateContent params={props.params} />
    </Suspense>
  );
}
