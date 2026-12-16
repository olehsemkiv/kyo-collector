"use client";

import { LogOut } from "lucide-react";
import { useRef } from "react";
import { useUnsavedChanges } from "@/components/navigation/unsaved-changes";
import { menuItemClasses } from "@/components/ui/menu-disclosure";

/** «Вийти»: повне завантаження сторінки, тож при незбережених змінах спершу питаємо власною модалкою. */
export function SignOutForm() {
  const guard = useUnsavedChanges(false);
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={formRef}
      action="/auth/signout"
      method="POST"
      onSubmit={(e) => {
        e.preventDefault();
        // form.submit() не викликає onSubmit повторно.
        guard.confirmLeave(() => formRef.current?.submit(), { leaving: true });
      }}
    >
      <button type="submit" className={menuItemClasses}>
        <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
        Вийти
      </button>
    </form>
  );
}
