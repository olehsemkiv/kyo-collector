import { unstable_rethrow } from "next/navigation";

/** Повідомлення, коли виклик server action кинув виняток (мережа, 5xx). */
export const NETWORK_ERROR_MESSAGE = "Немає зв'язку з сервером. Перевірте інтернет і спробуйте ще раз.";

/**
 * Для `catch` навколо виклику server action на клієнті: redirect()/notFound() з дії
 * приходять як винятки — їх віддаємо Next (навігація), решту перетворюємо на повідомлення.
 */
export function actionErrorMessage(error: unknown): string {
  unstable_rethrow(error);
  return NETWORK_ERROR_MESSAGE;
}
