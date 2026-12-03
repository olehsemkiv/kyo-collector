import { Suspense } from "react";
import { TemplatesSkeleton } from "@/components/templates/templates-skeleton";
import { UserTemplatesContent } from "./user-templates-content";

export default function UserTemplatesPage(props: PageProps<"/u/[username]/templates">) {
  return (
    <Suspense fallback={<TemplatesSkeleton />}>
      <UserTemplatesContent params={props.params} />
    </Suspense>
  );
}
