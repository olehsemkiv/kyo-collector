import type { GroupKind } from "@/lib/types/catalog";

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
