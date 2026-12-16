// Кольорова математика для діаграм: sRGB <-> лінійний sRGB <-> простір Oklab (Björn Ottosson) і полярна форма.
// Без залежностей. Hex збираємо шаблоном (див. `no-raw-colors`: літералів кольорів у коді немає).

export type Rgb = { r: number; g: number; b: number };
export type Ok = { L: number; a: number; b: number };
export type Polar = { L: number; C: number; h: number };

const toLinear = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
};
const fromLinear = (v: number) => {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return c * 255;
};

const HEX_RE = /^#([0-9a-fA-F]{6})$/;

export function parseHex(hex: string): Rgb | null {
  const m = HEX_RE.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v)));

/** `#rrggbb` (нижній регістр); канали округлюються й обрізаються до 0..255. */
export function toHex({ r, g, b }: Rgb): string {
  const part = (v: number) => byte(v).toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

export function rgbToOk({ r, g, b }: Rgb): Ok {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Нерозтиснутий результат: канали можуть вийти за 0..255 (колір поза гамою sRGB). */
export function okToRgbRaw({ L, a, b }: Ok): Rgb {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3);
  return {
    r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

const EPS = 0.0005;

export function inGamut(c: Rgb): boolean {
  return [c.r, c.g, c.b].every((v) => v >= -EPS * 255 && v <= 255 + EPS * 255);
}

export function okToPolar({ L, a, b }: Ok): Polar {
  return { L, C: Math.hypot(a, b), h: Math.atan2(b, a) };
}

export function polarToOk({ L, C, h }: Polar): Ok {
  return { L, a: C * Math.cos(h), b: C * Math.sin(h) };
}

/** Евклідова відстань в Oklab (ΔE; ~0.02 ледь помітна, ~0.1 явна різниця). */
export function deltaE(x: Ok, y: Ok): number {
  return Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
}

export function hexToOk(hex: string): Ok | null {
  const rgb = parseHex(hex);
  return rgb ? rgbToOk(rgb) : null;
}
