export type ProfileInput = { username: string; displayName: string };

export type ProfileValidation =
  | { ok: true; data: ProfileInput }
  | { ok: false; errors: { username?: string; displayName?: string } };

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/** Той самий regex, що й check-обмеження username у БД. */
export function isValidUsername(value: string): boolean {
  return USERNAME_RE.test(value);
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validateProfileInput(input: {
  username: string;
  displayName: string;
}): ProfileValidation {
  const username = normalizeUsername(input.username);
  const displayName = input.displayName.trim();
  const errors: { username?: string; displayName?: string } = {};

  if (!USERNAME_RE.test(username)) {
    errors.username =
      "Username: 3–20 символів, лише латиниця, цифри та підкреслення";
  }
  if (displayName.length < 1 || displayName.length > 50) {
    errors.displayName = "Ім’я: від 1 до 50 символів";
  }

  if (errors.username || errors.displayName) return { ok: false, errors };
  return { ok: true, data: { username, displayName } };
}
