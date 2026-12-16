// Домінантний колір обкладинки (чиста функція: однакова в браузері при завантаженні й у скрипті бекфілу).
import { rgbToOk, toHex } from "@/lib/color/oklab";

/** Значення `albums.cover_color`: `#rrggbb` нижнім регістром; усе інше -> null. */
export function sanitizeCoverColor(color: unknown): string | null {
  return typeof color === "string" && /^#[0-9a-f]{6}$/.test(color) ? color : null;
}

const ALPHA_MIN = 128;
const BASE_WEIGHT = 0.25;
/** Майже білі/чорні піксельні групи (OKLab L) — тло, яке не має перемагати предмет. */
const L_LIGHT = 0.95;
const L_DARK = 0.08;
const NEUTRAL_WEIGHT = 0.2;

type Bin = { n: number; r: number; g: number; b: number; sat: number };

/**
 * Домінантний колір за гістограмою 4096 бінів (4 біти на канал). Вага піксела = 0.25 + насиченість;
 * біни майже білого/чорного — ×0.2. Результат — середнє пікселів виграшного біна. Прозорі піксели
 * (альфа < 128) пропускаються. Порожній вхід або всі прозорі -> null.
 * `rgba` — плоский масив [r, g, b, a, …] (ImageData.data або вихід sharp.raw()).
 */
export function dominantColor(rgba: ArrayLike<number>): string | null {
  const bins = new Map<number, Bin>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < ALPHA_MIN) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const max = Math.max(r, g, b);
    const sat = max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
    const bin = bins.get(key);
    if (bin) {
      bin.n++;
      bin.r += r;
      bin.g += g;
      bin.b += b;
      bin.sat += sat;
    } else {
      bins.set(key, { n: 1, r, g, b, sat });
    }
  }
  let best: { weight: number; key: number; bin: Bin } | null = null;
  for (const [key, bin] of bins) {
    const mean = { r: bin.r / bin.n, g: bin.g / bin.n, b: bin.b / bin.n };
    const { L } = rgbToOk(mean);
    const factor = L > L_LIGHT || L < L_DARK ? NEUTRAL_WEIGHT : 1;
    const weight = (bin.n * BASE_WEIGHT + bin.sat) * factor;
    // за рівної ваги — менший ключ (детермінованість)
    if (!best || weight > best.weight || (weight === best.weight && key < best.key)) {
      best = { weight, key, bin };
    }
  }
  if (!best) return null;
  const { bin } = best;
  return toHex({ r: bin.r / bin.n, g: bin.g / bin.n, b: bin.b / bin.n });
}
