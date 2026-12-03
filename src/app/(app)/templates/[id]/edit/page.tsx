import { Suspense } from "react";
import { TemplateSkeleton } from "@/components/templates/templates-skeleton";
import { EditTemplateContent } from "./edit-template-content";

export default function EditTemplatePage(props: PageProps<"/templates/[id]/edit">) {
  return (
    <Suspense fallback={<TemplateSkeleton />}>
      <EditTemplateContent params={props.params} />
    </Suspense>
  );
}
