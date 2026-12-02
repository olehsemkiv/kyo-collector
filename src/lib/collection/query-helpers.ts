export type SortColumn =
  | "created_at"
  | "caption"
  | "group_name"
  | "member_name"
  | "quantity"
  | "id";

export type SortKey = { column: SortColumn; ascending: boolean; nullsFirst?: boolean };

export function escapeLike(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function captionPattern(q: string): string {
  return `%${escapeLike(q)}%`;
}

export function sortSpec(sort: "new" | "old" | "caption" | "group" | "qty"): SortKey[] {
  switch (sort) {
    case "old":
      return [
        { column: "created_at", ascending: true },
        { column: "id", ascending: true },
      ];
    case "caption":
      return [
        { column: "caption", ascending: true },
        { column: "created_at", ascending: false },
        { column: "id", ascending: false },
      ];
    case "group":
      return [
        { column: "group_name", ascending: true },
        { column: "member_name", ascending: true, nullsFirst: true },
        { column: "caption", ascending: true },
        { column: "id", ascending: true },
      ];
    case "qty":
      return [
        { column: "quantity", ascending: false },
        { column: "created_at", ascending: false },
        { column: "id", ascending: false },
      ];
    default:
      return [
        { column: "created_at", ascending: false },
        { column: "id", ascending: false },
      ];
  }
}

export function pageRange(page: number, size: number): { from: number; to: number } {
  return { from: (page - 1) * size, to: page * size - 1 };
}

export function totalPages(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

export function pluralCards(n: number): string {
  const m100 = n % 100;
  const m10 = n % 10;
  if (m100 >= 11 && m100 <= 14) return "карток";
  if (m10 === 1) return "картку";
  if (m10 >= 2 && m10 <= 4) return "картки";
  return "карток";
}
