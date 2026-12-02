export const KNOWN_AUTH_ERRORS = ["not_allowed", "auth_failed"] as const;
export type AuthErrorCode = (typeof KNOWN_AUTH_ERRORS)[number];

export function isKnownAuthError(code: string | null | undefined): code is AuthErrorCode {
  return KNOWN_AUTH_ERRORS.includes(code as AuthErrorCode);
}

/** Український текст помилки входу; null, якщо коду немає. */
export function authErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  switch (code) {
    case "not_allowed":
      return "Цей email не має доступу до kyo-collector.";
    case "auth_failed":
      return "Не вдалося увійти. Спробуйте ще раз.";
    default:
      return "Сталася помилка під час входу. Спробуйте ще раз.";
  }
}
