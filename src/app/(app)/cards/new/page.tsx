import { Suspense } from "react";
import { NewCardContent } from "./new-card-content";

export default function NewCardPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-zinc-900">Нова картка</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-md bg-zinc-100" />}>
        <NewCardContent />
      </Suspense>
    </div>
  );
}
