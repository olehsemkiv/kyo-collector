"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/components/ui/cn";

/**
 * «Ще N тегів»: розгортає приховані чипи в ТОЙ САМИЙ ряд (перенос), кнопка стає «Згорнути» в кінці.
 * `children` — серверні `<li>` з чипами.
 */
export function TagChipsMore({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      {open && (
        <li id={id} className="contents">
          <ul className="contents">{children}</ul>
        </li>
      )}
      <li className="shrink-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 text-sm text-muted interactive hover:border-accent hover:text-fg focus-visible:focus-ring"
        >
          {open ? "Згорнути" : label}
          <ChevronDown
            aria-hidden="true"
            strokeWidth={2}
            className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-180")}
          />
        </button>
      </li>
    </>
  );
}
