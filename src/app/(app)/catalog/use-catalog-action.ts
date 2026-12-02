"use client";

import { useActionState } from "react";
import type { CatalogFormState } from "./actions";

const initialState: CatalogFormState = { status: "idle" };

type CatalogAction = (
  prev: CatalogFormState,
  formData: FormData,
) => Promise<CatalogFormState>;

/**
 * Обгортка над useActionState: при помилці додає до стану надіслані значення,
 * щоб форма (яку React скидає після дії) не втрачала введений текст.
 */
export function useCatalogAction(action: CatalogAction) {
  return useActionState(
    async (prev: CatalogFormState, formData: FormData): Promise<CatalogFormState> => {
      const result = await action(prev, formData);
      if (result.status !== "error") return result;
      const values: Record<string, string> = {};
      for (const [key, value] of formData.entries()) {
        if (typeof value === "string") values[key] = value;
      }
      return { ...result, values };
    },
    initialState,
  );
}
