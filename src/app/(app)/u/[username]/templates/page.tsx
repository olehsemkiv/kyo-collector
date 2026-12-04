import type { Metadata } from "next";
import { friendMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { TemplatesSkeleton } from "@/components/templates/templates-skeleton";
import { UserTemplatesContent } from "./user-templates-content";

export function generateMetadata(props: PageProps<"/u/[username]/templates">): Promise<Metadata> {
  return friendMetadata(props, "templates");
}

export default function UserTemplatesPage(props: PageProps<"/u/[username]/templates">) {
  return (
    <Suspense fallback={<TemplatesSkeleton />}>
      <UserTemplatesContent params={props.params} />
    </Suspense>
  );
}
