// Чиста логіка ActionMenu (без React і DOM) — покривається Vitest.

/** Наступний пункт меню за клавішею: стрілки ходять по колу, Home/End стрибають. -1 — немає пунктів. */
export function nextMenuIndex(key: string, index: number, count: number): number {
  if (count <= 0) return -1;
  const last = count - 1;
  switch (key) {
    case "ArrowDown":
      return index < 0 || index >= last ? 0 : index + 1;
    case "ArrowUp":
      return index <= 0 ? last : index - 1;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return index;
  }
}
