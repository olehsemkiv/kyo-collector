// Колір шматка діаграми з обкладинки альбому: корекція під контраст до обох тем і розведення сусідів.
// Чисті функції; сирий колір зберігається в `albums.cover_color`, а тут він адаптується під час рендеру.
import { contrast } from "@/lib/design/wcag";
import {
  deltaE,
  hexToOk,
  inGamut,
  okToPolar,
  okToRgbRaw,
  polarToOk,
  toHex,
  type Ok,
  type Polar,
} from "@/lib/color/oklab";
import { CHART_COLORS, CHART_SURFACES, COLOR_NONE, COLOR_OTHER } from "./palette";

/** Мінімальний контраст шматка до поверхні (WCAG 1.4.11) — той самий критерій, що в `palette.test.ts`. */
export const MIN_CONTRAST = 3;
/** Сіра/чорно-біла обкладинка (хрома Oklab нижче порогу) сплутається з «Інше»/«Решта» — беремо палітру. */
export const MIN_CHROMA = 0.04;
/** Мінімальна відстань Oklab між сусідніми шматками (і до «Інше»/«Решта»). */
export const MIN_DELTA_E = 0.08;

const SHIFT_STEPS = [0.03, -0.03, 0.06, -0.06, 0.09, -0.09, 0.12, -0.12];

function contrastOk(hex: string): boolean {
  return contrast(hex, CHART_SURFACES.light) >= MIN_CONTRAST && contrast(hex, CHART_SURFACES.dark) >= MIN_CONTRAST;
}

/** Hex для (L, C, h): якщо колір поза sRGB — зменшуємо хрому, доки не влізе. */
function render({ L, C, h }: Polar): string {
  let c = C;
  if (!inGamut(okToRgbRaw(polarToOk({ L, C, h })))) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(okToRgbRaw(polarToOk({ L, C: mid, h })))) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  return toHex(okToRgbRaw(polarToOk({ L, C: c, h })));
}

/**
 * Адаптує сирий колір обкладинки: зберігає тон і (наскільки можна) хрому, підбирає світлоту,
 * щоб контраст і до світлої, і до темної поверхні був ≥ 3:1. Сіре/нечитабельне -> null.
 */
export function chartColorFromCover(hex: string): string | null {
  const ok = hexToOk(hex);
  if (!ok) return null;
  const p = okToPolar(ok);
  if (p.C < MIN_CHROMA) return null;
  const first = render(p);
  if (contrastOk(first)) return first;

  // Занадто світлий -> темнимо до межі контрасту з білою поверхнею; занадто темний -> світлимо до межі з темною.
  const tooLight = contrast(first, CHART_SURFACES.light) < MIN_CONTRAST;
  const surface = tooLight ? CHART_SURFACES.light : CHART_SURFACES.dark;
  let good = tooLight ? 0 : 1; // межа, на якій умова виконується
  let bad = p.L;
  for (let i = 0; i < 30; i++) {
    const mid = (good + bad) / 2;
    if (contrast(render({ ...p, L: mid }), surface) >= MIN_CONTRAST) good = mid;
    else bad = mid;
  }
  // добираємо крок за кроком (округлення до 8 біт може зіпсувати рівно граничне значення)
  let L = good;
  for (let i = 0; i < 60 && !contrastOk(render({ ...p, L })); i++) L += tooLight ? -0.003 : 0.003;
  const out = render({ ...p, L });
  return contrastOk(out) ? out : null;
}

type Entry = { key: string; kind: "item" | "none" | "other" };

function minDistance(c: Ok, taken: readonly Ok[]): number {
  return taken.length === 0 ? Infinity : Math.min(...taken.map((t) => deltaE(c, t)));
}

/**
 * Кольори шматків за порядком: колір з обкладинки (скоригований), а якщо він надто схожий на вже призначений
 * чи на «Інше»/«Решта» — зсув світлоти в межах контрастної смуги, інакше наступний колір палітри.
 * Альбоми без кольору (або з сірим) — колір палітри. Повертає мапу key -> hex для kind "item". Детерміновано.
 */
export function assignSliceColors(
  items: readonly Entry[],
  coverColorByKey: ReadonlyMap<string, string | null | undefined>,
  palette: readonly string[] = CHART_COLORS,
): Map<string, string> {
  const result = new Map<string, string>();
  const taken: Ok[] = [COLOR_NONE, COLOR_OTHER].map((c) => hexToOk(c)!);
  const usedPalette = new Set<string>();

  /** Запасний пул: палітра, а потім її кольори зі зсувом світлоти (в межах контрастної смуги). */
  const variants = (): string[] => {
    const out: string[] = [];
    for (const d of SHIFT_STEPS) {
      for (const c of palette) {
        const p = okToPolar(hexToOk(c)!);
        const v = render({ ...p, L: p.L + d });
        if (contrastOk(v) && !out.includes(v) && !palette.includes(v)) out.push(v);
      }
    }
    return out;
  };
  let variantPool: string[] | null = null;

  const pickPalette = (): string => {
    const free = palette.filter((c) => !usedPalette.has(c));
    const far = free.find((c) => minDistance(hexToOk(c)!, taken) >= MIN_DELTA_E);
    if (far) {
      usedPalette.add(far);
      return far;
    }
    // Палітри бракує: беремо найвіддаленіший варіант серед палітри й її світліших/темніших версій.
    variantPool ??= variants();
    const pool = [...palette, ...variantPool];
    let best = pool[0];
    let bestDist = -1;
    for (const c of pool) {
      const d = minDistance(hexToOk(c)!, taken);
      if (d > bestDist) {
        best = c;
        bestDist = d;
      }
    }
    if (palette.includes(best)) usedPalette.add(best);
    return best;
  };

  for (const item of items) {
    if (item.kind !== "item") continue;
    const raw = coverColorByKey.get(item.key);
    let color: string | null = raw ? chartColorFromCover(raw) : null;
    if (color) {
      const ok = hexToOk(color)!;
      if (minDistance(ok, taken) < MIN_DELTA_E) {
        const p = okToPolar(ok);
        let shifted: string | null = null;
        for (const d of SHIFT_STEPS) {
          const candidate = render({ ...p, L: p.L + d });
          if (contrastOk(candidate) && minDistance(hexToOk(candidate)!, taken) >= MIN_DELTA_E) {
            shifted = candidate;
            break;
          }
        }
        color = shifted;
      }
    }
    const final = color ?? pickPalette();
    taken.push(hexToOk(final)!);
    result.set(item.key, final);
  }
  return result;
}
