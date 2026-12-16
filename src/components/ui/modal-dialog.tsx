"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "./cn";

/**
 * Каркас модального вікна на `<dialog>.showModal()`: top layer, `inert` решти сторінки, фокус у діалозі.
 * Escape й клік по затемненню викликають `onClose` (якщо не `busy`); при закритті/демонтажі фокус
 * повертається туди, де був до відкриття (це робить сам `dialog.close()`).
 * Вміст (заголовок, кнопки) — на боці викликача; `titleId`/`descriptionId` пов'язують його з діалогом.
 */
export function ModalDialog({
  open = true,
  onClose,
  titleId,
  descriptionId,
  busy = false,
  size = "md",
  className,
  children,
}: {
  /** Типово відкритий: діалог монтують лише коли він потрібен. */
  open?: boolean;
  onClose: () => void;
  titleId: string;
  descriptionId?: string;
  /** Триває дія: Escape й клік по затемненню не закривають. */
  busy?: boolean;
  /** Ширина: `sm` — підтвердження, `md` — форми. */
  size?: "sm" | "md";
  /** Додаткові класи вмісту (обгортка всередині діалогу). */
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Закриваємо по затемненню лише якщо і натискання, і клік були на самому <dialog> (виділення тексту не закриває).
  const downOnBackdrop = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    return () => {
      if (d.open) d.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // клік по затемненню (backdrop належить самому <dialog>), а не по вмісту
        const startedOnBackdrop = downOnBackdrop.current === true;
        downOnBackdrop.current = false;
        if (startedOnBackdrop && e.target === e.currentTarget && !busy) onClose();
      }}
      className={cn(
        "m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-panel border border-line bg-surface p-0 text-fg shadow-pop backdrop:bg-overlay",
        size === "sm" ? "w-[min(28rem,calc(100vw-2rem))]" : "w-[min(32rem,calc(100vw-2rem))]",
      )}
    >
      <div className={cn("p-5", className)}>{children}</div>
    </dialog>
  );
}
