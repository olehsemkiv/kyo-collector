/** Пошук «схожих» карток каталогу для панелі «Уже є в каталозі». Чисті функції. */

/** Мінімальна схожість назв, щоб картка потрапила в «Ймовірно, це та сама картка». */
export const SIMILAR_THRESHOLD = 0.3;

/** NFKC, нижній регістр, `.`/`-`/`_` та пробіли згортаються в один пробіл. */
export function normalizeCaption(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[.\-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(s: string): Set<string> {
  return new Set(s.split(" ").filter(Boolean));
}

/** 1 — точний збіг; 0.7 — один підпис містить інший; інакше Jaccard за словами (0..0.6). */
export function captionSimilarity(a: string, b: string): number {
  const na = normalizeCaption(a);
  const nb = normalizeCaption(b);
  if (na === "" || nb === "") return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.7;
  const ta = tokens(na);
  const tb = tokens(nb);
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  const union = ta.size + tb.size - common;
  return union === 0 ? 0 : (common / union) * 0.6;
}

type Candidate = { caption: string; created_at: string };

const byDate = (a: Candidate, b: Candidate) =>
  a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;

/**
 * Упорядковує картки каталогу для панелі «Уже є в каталозі». `likely` — точні збіги назви (нові першими),
 * далі ті, у кого схожість >= SIMILAR_THRESHOLD (найсхожіші першими); `rest` — решта за датою (нові першими).
 * Без назви `likely` порожній. Нічого не відкидає. Не мутує вхід, порядок стабільний.
 */
export function orderCatalogMatches<T extends Candidate>(
  candidates: T[],
  caption: string,
): { likely: T[]; rest: T[] } {
  const target = normalizeCaption(caption);
  if (target === "") return { likely: [], rest: [...candidates].sort(byDate) };
  const exact: T[] = [];
  const similar: { c: T; score: number }[] = [];
  const rest: T[] = [];
  for (const c of candidates) {
    if (normalizeCaption(c.caption) === target) {
      exact.push(c);
      continue;
    }
    const score = captionSimilarity(c.caption, caption);
    if (score >= SIMILAR_THRESHOLD) similar.push({ c, score });
    else rest.push(c);
  }
  exact.sort(byDate);
  similar.sort((x, y) => y.score - x.score || byDate(x.c, y.c));
  rest.sort(byDate);
  return { likely: [...exact, ...similar.map((r) => r.c)], rest };
}
