import type { GroupKind } from "@/lib/types/catalog";
import type { CardMember } from "@/lib/types/card";

/** Підпис картки без альбому (`album_id null`) скрізь в інтерфейсі. */
export const NO_ALBUM_LABEL = "Інше";

/** Юніт-картка: 2+ учасниць. */
export function isUnit(members: readonly CardMember[]): boolean {
  return members.length >= 2;
}

/** Підпис учасниць за алфавітом («Yeji, Yuna»); порожньо (уся група) — null. */
export function memberLabel(members: readonly CardMember[]): string | null {
  if (members.length === 0) return null;
  return sortMembers(members).map((m) => m.name).join(", ");
}

/** Єдине місце порядку учасниць: за іменем (uk), потім id. Не мутує вхід. */
export function sortMembers<T extends CardMember>(members: readonly T[]): T[] {
  return [...members].sort((a, b) => a.name.localeCompare(b.name, "uk") || a.id.localeCompare(b.id));
}

/** «Гурт · Учасниця · Альбом». Для соло (за kind) учасницю не показуємо: вона тезка виконавця. */
export function cardSubtitle(p: {
  groupName: string;
  memberName?: string | null;
  albumTitle?: string | null;
  groupKind?: GroupKind;
}): string {
  const parts = [p.groupName];
  const member = p.memberName?.trim();
  if (member && p.groupKind !== "solo") parts.push(member);
  if (p.albumTitle) parts.push(p.albumTitle);
  return parts.join(" · ");
}

export function groupKindLabel(kind: GroupKind): string {
  return kind === "solo" ? "Соло" : "Гурт";
}
