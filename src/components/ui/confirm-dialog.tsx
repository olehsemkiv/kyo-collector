"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";

/** Власний діалог підтвердження (замість window.confirm, який вішає автоматизацію). */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = "Скасувати",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const messageId = `${uid}-message`;

  return (
    <ModalDialog
      open={open}
      onClose={onCancel}
      titleId={titleId}
      descriptionId={messageId}
      busy={busy}
      size="sm"
    >
      <h2 id={titleId} className="text-base font-semibold text-fg">
        {title}
      </h2>
      <p id={messageId} className="mt-2 whitespace-pre-line text-sm text-muted">
        {message}
      </p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" autoFocus onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} disabled={busy}>
          {busy ? "Зачекайте…" : confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  );
}
