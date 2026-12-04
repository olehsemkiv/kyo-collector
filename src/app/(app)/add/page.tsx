import type { Metadata } from "next";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AddCardContent } from "./add-card-content";

export const metadata: Metadata = { title: PAGE_TITLES.add };

export default function AddPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
      <AddCardContent />
    </Suspense>
  );
}
