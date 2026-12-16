"use client";

import { useRef, useState } from "react";
import { ConfirmDialog } from "./confirm-dialog";

/**
 * `<form>`, що перед відправкою питає підтвердження власною модалкою (замість window.confirm).
 * Кнопка сабміту лишається в `children`. Підтвердження -> `requestSubmit()` без повторного питання.
 */
export function ConfirmForm({
  action,
  confirm,
  className,
  children,
}: {
  action: string | ((formData: FormData) => void | Promise<void>);
  confirm: { title: string; message: string; confirmLabel: string; danger?: boolean };
  className?: string;
  children: React.ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const confirmed = useRef(false);
  const submitter = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <form
        ref={formRef}
        action={action}
        className={className}
        onSubmit={(e) => {
          if (confirmed.current) {
            confirmed.current = false;
            return;
          }
          e.preventDefault();
          submitter.current = (e.nativeEvent as SubmitEvent).submitter;
          setOpen(true);
        }}
      >
        {children}
      </form>
      <ConfirmDialog
        open={open}
        title={confirm.title}
        message={confirm.message}
        confirmLabel={confirm.confirmLabel}
        danger={confirm.danger}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          confirmed.current = true;
          try {
            // requestSubmit синхронно викликає onSubmit; якщо валідація зупинила відправку — прапорець скидаємо.
            formRef.current?.requestSubmit(submitter.current);
          } catch {
            // submitter більше не належить формі — відправляємо без нього
            formRef.current?.requestSubmit();
          } finally {
            confirmed.current = false;
          }
        }}
      />
    </>
  );
}
