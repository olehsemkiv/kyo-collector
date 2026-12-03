import type { CollectionStatus } from "./status";

/** Скільки карток може бути у вітрині. Джерело правди — тригер у БД (тест звіряє число з міграцією). */
export const SHOWCASE_LIMIT = 12;

/** У вітрину можна додати лише картку «В наявності». */
export function canFeature(status: CollectionStatus | null | undefined): boolean {
  return status === "have";
}
