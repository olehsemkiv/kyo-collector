import type { Metadata } from "next";
import { cardMetadata } from "@/lib/metadata/resolvers";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CardDetailContent } from "./card-detail-content";

export function generateMetadata(props: PageProps<"/cards/[id]">): Promise<Metadata> {
  return cardMetadata(props);
}

export default function CardPage(props: PageProps<"/cards/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-panel" />}>
      <CardDetailContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
