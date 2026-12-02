import { isValidUsername, normalizeUsername } from "@/lib/profile/validation";

/** Сегмент шляху `/u/<seg>` -> валідний username або null. Не кидає. */
export function parseUsernameSegment(raw: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const username = normalizeUsername(decoded);
  return isValidUsername(username) ? username : null;
}
