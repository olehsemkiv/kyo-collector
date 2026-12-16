"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { ItemEditDialog } from "./item-edit-dialog";

/** Остання плитка сітки: кругла «+» для учасниці, квадратна для альбому -> модалка створення (лише назва й дата). */
export function AddTile({
  kind,
  groupId,
  userId,
  label,
}: {
  kind: "member" | "album";
  groupId: string;
  userId: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      {/* Лише «+» розміром з аватар / обкладинку, без підпису (назва — в aria-label і title). */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={label}
        title={label}
        className="group flex w-full flex-col items-center rounded-tile p-1.5 focus-visible:focus-ring"
      >
        <span className={cn("block w-full", kind === "member" && "px-2")}>
          <span
            aria-hidden="true"
            className={cn(
              "flex aspect-square w-full items-center justify-center border border-dashed border-line-strong text-muted interactive",
              "group-hover:border-accent group-hover:bg-accent-soft group-hover:text-accent-ink",
              kind === "member" ? "rounded-full" : "rounded-tile",
            )}
          >
            <Plus size={24} strokeWidth={1.75} />
          </span>
        </span>
      </button>
      {open && <ItemEditDialog mode="create" kind={kind} groupId={groupId} userId={userId} onClose={() => setOpen(false)} />}
    </li>
  );
}
