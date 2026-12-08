"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { PhotoBadge } from "@/components/ui/photo-badge";
import { submitAddToCollection } from "@/lib/collection/add-client";
import { COLLECTION_STATUSES, STATUS_LABELS, type CollectionStatus } from "@/lib/collection/status";
import { announce } from "@/lib/a11y/announce";
import { QUICK_ADD_SCOPE_ATTR } from "./quick-add-scope";
import { STATUS_ICONS, STATUS_INK, StatusPhotoBadge } from "./status-badge";

/**
 * Кругла кнопка «+» на фото картки: меню з трьох статусів, вибір одразу додає картку (кількість 1).
 * Лежить поруч із `<Link>` плитки (не всередині), позиціонується відносно найближчого `relative`-предка.
 * Після успіху замість «+» показує бейдж статусу; на сторінці каталогу серверна плитка перерендериться сама.
 * З `onAdded` власного бейджа немає: батько сам показує статус (без «стрибка»), а «+» розмонтовується.
 * Успіх оголошується через постійну live region (`announce`).
 */
export function QuickAdd({
  cardId,
  caption,
  onAdded,
  badgeClassName = "absolute left-3.5 top-3.5",
  size = "md",
}: {
  cardId: string;
  caption: string;
  onAdded?: (cardId: string, status: CollectionStatus) => void;
  /** Позиція бейджа після додавання (збігається з бейджем усередині посилання плитки). */
  badgeClassName?: string;
  /** `sm` — мала кнопка без великої зони натиску (мініатюри `/add`). */
  size?: "md" | "sm";
}) {
  const uid = useId();
  const triggerId = `quick-add-${uid.replace(/:/g, "")}`;
  const router = useRouter();
  const [added, setAdded] = useState<CollectionStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);

  function add(status: CollectionStatus) {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    // Після успіху тригер зникне: фокус одразу переходить на посилання плитки (воно лишається в DOM).
    document
      .getElementById(triggerId)
      ?.closest(`[${QUICK_ADD_SCOPE_ATTR}]`)
      ?.querySelector<HTMLElement>("a[href]")
      ?.focus({ preventScroll: true });
    startTransition(async () => {
      const res = await submitAddToCollection(cardId, status);
      if (res.ok) {
        announce(`Додано в колекцію: ${STATUS_LABELS[status]}`);
        if (onAdded) onAdded(cardId, status);
        else setAdded(status);
      } else {
        setError(res.message);
        // Картку додали деінде: підтягуємо справжній статус.
        if (res.alreadyInCollection) router.refresh();
      }
      busy.current = false;
    });
  }

  if (added) {
    return (
      <StatusPhotoBadge
        status={added}
        label={added === "have" ? "У колекції" : undefined}
        className={`${badgeClassName} pointer-events-none`}
      />
    );
  }

  const items: ActionMenuItem[] = COLLECTION_STATUSES.map((s) => ({
    key: s,
    label: STATUS_LABELS[s],
    icon: STATUS_ICONS[s],
    iconClassName: STATUS_INK[s],
    onSelect: () => add(s),
  }));

  return (
    <>
      <ActionMenu
        id={triggerId}
        label={`Додати «${caption}» в колекцію`}
        menuLabel={`Статус для «${caption}»`}
        heading="Додати як"
        items={items}
        align="end"
        disabled={pending}
        triggerClassName={
          size === "sm"
            ? "group absolute right-1.5 top-1.5 flex size-7 items-center justify-center rounded-full interactive focus-visible:focus-ring aria-disabled:opacity-60"
            : "group absolute right-1 top-1 flex size-11 items-center justify-center rounded-full interactive focus-visible:focus-ring aria-disabled:opacity-60"
        }
      >
        <PhotoBadge
          shape="circle"
          tone="accent"
          icon={pending ? Loader2 : Plus}
          iconClassName={pending ? "animate-spin motion-reduce:animate-none" : undefined}
          className="interactive group-hover:ring-2 group-hover:ring-photo-accent"
        />
      </ActionMenu>
      {error && (
        <p
          role="alert"
          className={`absolute inset-x-2 ${size === "sm" ? "top-9" : "top-12"} z-10 rounded-control bg-danger-soft px-2 py-1 text-xs text-danger-ink shadow-pop`}
        >
          {error}
        </p>
      )}
    </>
  );
}
