"use client";

import { useState } from "react";
import { Lock, Pencil } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { ItemEditDialog } from "./item-edit-dialog";

type TagItem = { id: string; name: string; is_system: boolean; created_by: string | null };

const CHIP =
  "inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[13px]";

/**
 * Теги хмарою чипів: системні — з замком (не змінюються), свої — кнопка (модалка: назва, видалення),
 * чужі — статичні. Додавання нового тегу — окреме поле поруч (`CreateForm`).
 */
export function TagCloud({ tags, userId }: { tags: TagItem[]; userId: string }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Теги">
      {tags.map((t) =>
        t.is_system ? (
          <li key={t.id} className="max-w-full">
            <span className={cn(CHIP, "text-muted")} title="Системний тег — не змінюється">
              <Lock size={12} strokeWidth={2} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{t.name}</span>
              <span className="sr-only">, системний</span>
            </span>
          </li>
        ) : t.created_by === userId ? (
          <OwnTag key={t.id} tag={t} userId={userId} />
        ) : (
          <li key={t.id} className="max-w-full">
            <span className={cn(CHIP, "text-fg")} title="Змінювати може лише автор">
              <span className="truncate">{t.name}</span>
            </span>
          </li>
        ),
      )}
    </ul>
  );
}

function OwnTag({ tag, userId }: { tag: TagItem; userId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="max-w-full">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Редагувати «${tag.name}»`}
        className={cn(CHIP, "cursor-pointer text-fg interactive hover:border-accent hover:bg-accent-soft hover:text-accent-ink focus-visible:focus-ring")}
      >
        <span className="truncate">{tag.name}</span>
        <Pencil size={12} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-subtle" />
      </button>
      {open && (
        <ItemEditDialog
          mode="edit"
          kind="tag"
          item={{ id: tag.id, label: tag.name }}
          userId={userId}
          confirmText={`Видалити тег «${tag.name}»?`}
          onClose={() => setOpen(false)}
        />
      )}
    </li>
  );
}
