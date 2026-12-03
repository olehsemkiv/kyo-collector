"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        icon={TriangleAlert}
        headingLevel={2}
        title="Не вдалося завантажити сторінку"
        action={<Button onClick={() => retry()}>Спробувати ще раз</Button>}
      />
    </div>
  );
}
