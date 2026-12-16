import { describe, expect, it } from "vitest";
import { dominantColor } from "./cover-color";

const px = (n: number, r: number, g: number, b: number, a = 255) => Array.from({ length: n }, () => [r, g, b, a]).flat();

describe("dominantColor: крайні випадки", () => {
  it("лише чорне -> чорний; лише біле -> білий", () => {
    expect(dominantColor(px(10, 0, 0, 0))).toBe("#000000");
    expect(dominantColor(px(10, 255, 255, 255))).toBe("#ffffff");
  });
  it("межа альфи: 128 враховується, 127 — ні", () => {
    expect(dominantColor(px(5, 10, 200, 10, 128))).toBe("#0ac80a");
    expect(dominantColor(px(5, 10, 200, 10, 127))).toBeNull();
  });
  it("довжина не кратна 4: хвіст ігнорується без винятку", () => {
    expect(dominantColor([...px(3, 200, 10, 10), 1, 2, 3])).toBe("#c80a0a");
    expect(dominantColor([1, 2, 3])).toBeNull();
  });
  it("кілька відтінків одного біна усереднюються", () => {
    const out = dominantColor([...px(5, 200, 16, 16), ...px(5, 207, 31, 31)]);
    expect(out).toBe("#cc1818");
  });
  it("яскравий малий предмет перемагає велике біле тло навіть при 90/10", () => {
    expect(dominantColor([...px(900, 255, 255, 255), ...px(100, 230, 20, 60)])).toBe("#e6143c");
  });
  it("сірий середній тон не перемагає насичений при рівній кількості", () => {
    expect(dominantColor([...px(50, 128, 128, 128), ...px(50, 220, 30, 30)])).toBe("#dc1e1e");
  });
  it("при абсолютній рівності ваг результат детермінований, не залежить від порядку", () => {
    const a = [...px(10, 200, 20, 20), ...px(10, 20, 20, 200)];
    const b = [...px(10, 20, 20, 200), ...px(10, 200, 20, 20)];
    expect(dominantColor(a)).toBe(dominantColor(b));
  });
  it("великий зображення 48x48 працює швидко й дає hex", () => {
    const t = Date.now();
    const out = dominantColor(px(48 * 48, 90, 140, 200));
    expect(out).toBe("#5a8cc8");
    expect(Date.now() - t).toBeLessThan(500);
  });
});
