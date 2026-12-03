import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { CardDetailContent } from "./card-detail-content";

export default function CardPage(props: PageProps<"/cards/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-panel" />}>
      <CardDetailContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
