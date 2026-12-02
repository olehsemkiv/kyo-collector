/** Пошук «схожих» карток каталогу для м'якого попередження про дублікати. Чисті функції. */

export const MAX_SIMILAR = 8;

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

/**
 * `exact` — нормалізований підпис збігається; `similar` — решта, спершу найсхожіші
 * (порожній підпис — за датою, нові першими). Разом не більше MAX_SIMILAR.
 */
export function rankSimilarCards<T extends Candidate>(
  candidates: T[],
  caption: string,
): { exact: T[]; similar: T[] } {
  const target = normalizeCaption(caption);
  const byDate = (a: T, b: T) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0);
  if (target === "") {
    return { exact: [], similar: [...candidates].sort(byDate).slice(0, MAX_SIMILAR) };
  }
  const exact: T[] = [];
  const rest: { c: T; score: number }[] = [];
  for (const c of candidates) {
    if (normalizeCaption(c.caption) === target) exact.push(c);
    else rest.push({ c, score: captionSimilarity(c.caption, caption) });
  }
  rest.sort((x, y) => y.score - x.score || byDate(x.c, y.c));
  exact.sort(byDate);
  const exactCut = exact.slice(0, MAX_SIMILAR);
  return {
    exact: exactCut,
    similar: rest.slice(0, MAX_SIMILAR - exactCut.length).map((r) => r.c),
  };
}
