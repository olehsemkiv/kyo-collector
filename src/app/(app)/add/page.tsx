import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AddCardContent } from "./add-card-content";

export default function AddPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
      <AddCardContent />
    </Suspense>
  );
}
