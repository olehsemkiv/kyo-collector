import type { RawSearchParams } from "@/lib/collection/params";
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

export type UserParam =
  | { kind: "none" }
  | { kind: "user"; username: string }
  | { kind: "invalid" };

/** `?user=<username>`: бере перше значення; порожнє = none. Не кидає. */
export function parseUserParam(raw: RawSearchParams): UserParam {
  const value = Object.prototype.hasOwnProperty.call(raw, "user") ? raw.user : undefined;
  const first = Array.isArray(value) ? value[0] : value;
  if (first === undefined || first === "") return { kind: "none" };
  if (typeof first !== "string") return { kind: "invalid" };
  const username = normalizeUsername(first);
  return isValidUsername(username) ? { kind: "user", username } : { kind: "invalid" };
}
