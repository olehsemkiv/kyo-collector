export class ExportAbortedError extends Error {
  constructor() {
    super("Експорт скасовано");
    this.name = "ExportAbortedError";
  }
}

export type ExportErrorKind = "data" | "session" | "zip";

export class ExportError extends Error {
  readonly kind: ExportErrorKind;
  constructor(kind: ExportErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ExportError";
    this.kind = kind;
  }
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ExportAbortedError();
}

/** Текст для користувача українською. */
export function exportErrorMessage(error: unknown): string {
  if (error instanceof ExportError) {
    if (error.kind === "session") return "Сесія закінчилась — оновіть сторінку й увійдіть знову.";
    if (error.kind === "zip") return "Не вдалося запакувати архів. Спробуйте ще раз або закрийте зайві вкладки.";
    return "Не вдалося прочитати дані. Перевірте з’єднання і спробуйте ще раз.";
  }
  return "Не вдалося створити архів. Спробуйте ще раз.";
}
