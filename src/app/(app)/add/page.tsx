import { Suspense } from "react";
import { AddCardContent } from "./add-card-content";

export default function AddPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-zinc-100" />}>
      <AddCardContent />
    </Suspense>
  );
}
