import type { Metadata } from "next";
import { friendTemplateMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { TemplateSkeleton } from "@/components/templates/templates-skeleton";
import { UserTemplateContent } from "./user-template-content";

export function generateMetadata(props: PageProps<"/u/[username]/templates/[id]">): Promise<Metadata> {
  return friendTemplateMetadata(props);
}

export default function UserTemplatePage(props: PageProps<"/u/[username]/templates/[id]">) {
  return (
    <Suspense fallback={<TemplateSkeleton />}>
      <UserTemplateContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
