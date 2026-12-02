import { Suspense } from "react";
import { CardDetailContent } from "./card-detail-content";

export default function CardPage(props: PageProps<"/cards/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-zinc-100" />}>
      <CardDetailContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
