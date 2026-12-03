import { Suspense } from "react";
import { TemplateSkeleton } from "@/components/templates/templates-skeleton";
import { TemplateContent } from "./template-content";

export default function TemplatePage(props: PageProps<"/templates/[id]">) {
  return (
    <Suspense fallback={<TemplateSkeleton />}>
      <TemplateContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
