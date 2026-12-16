import type { Metadata } from "next";
import { Suspense } from "react";
import { PAGE_TITLES } from "@/lib/metadata/titles";
import { Skeleton } from "@/components/ui/skeleton";
import { TagsContent } from "./tags-content";

export const metadata: Metadata = { title: PAGE_TITLES.addTags };

export default function AddTagsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
      <TagsContent />
    </Suspense>
  );
}
