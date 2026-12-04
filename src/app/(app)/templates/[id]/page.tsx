import type { Metadata } from "next";
import { templateMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { TemplateSkeleton } from "@/components/templates/templates-skeleton";
import { TemplateContent } from "./template-content";

export function generateMetadata(props: PageProps<"/templates/[id]">): Promise<Metadata> {
  return templateMetadata(props);
}

export default function TemplatePage(props: PageProps<"/templates/[id]">) {
  return (
    <Suspense fallback={<TemplateSkeleton />}>
      <TemplateContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
