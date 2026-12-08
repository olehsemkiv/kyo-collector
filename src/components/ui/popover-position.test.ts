import { describe, expect, it } from "vitest";
import { placePopover } from "./popover-position";

const VP = { width: 1000, height: 800 };
const trig = (left: number, top: number, width = 200, height = 36) => ({
  left,
  top,
  width,
  right: left + width,
  bottom: top + height,
});

describe("placePopover", () => {
  it("відкривається вниз під тригером", () => {
    const p = placePopover(trig(100, 100), VP, 300, 288);
    expect(p.side).toBe("bottom");
    expect(p.top).toBe(136 + 4);
    expect(p.left).toBe(100);
  });

  it("вгору, коли знизу мало місця, а вгорі більше", () => {
    const p = placePopover(trig(100, 700), VP, 300, 288);
    expect(p.side).toBe("top");
    expect(p.top + 300).toBe(700 - 4);
  });

  it("лишається внизу, якщо внизу більше місця, ніж вгорі, навіть коли панель не вміщається", () => {
    const p = placePopover(trig(100, 50), VP, 900, 288);
    expect(p.side).toBe("bottom");
  });

  it("maxHeight не більший за доступне місце", () => {
    const down = placePopover(trig(100, 100), VP, 900, 288);
    expect(down.maxHeight).toBe(800 - 136 - 4 - 8);
    const up = placePopover(trig(100, 700), VP, 900, 288);
    expect(up.side).toBe("top");
    expect(up.maxHeight).toBe(700 - 4 - 8);
    expect(up.top).toBeGreaterThanOrEqual(8);
  });

  it("притискається до правого краю з відступом 8px", () => {
    const p = placePopover(trig(900, 100, 90), VP, 200, 288);
    expect(p.width).toBe(288);
    expect(p.left + p.width).toBe(1000 - 8);
  });

  it("притискається до лівого краю", () => {
    const p = placePopover(trig(-50, 100), VP, 200, 288);
    expect(p.left).toBe(8);
  });

  it("ширина не менша за тригер і мінімум, не більша за вікно", () => {
    expect(placePopover(trig(10, 10, 400), VP, 100, 288).width).toBe(400);
    expect(placePopover(trig(10, 10, 100), VP, 100, 288).width).toBe(288);
    expect(placePopover(trig(0, 10, 100), { width: 200, height: 800 }, 100, 288).width).toBe(184);
  });

  it("угору: bottom прив'язаний до верху тригера, незалежно від висоти панелі", () => {
    const a = placePopover(trig(100, 700), VP, 300, 288);
    const b = placePopover(trig(100, 700), VP, 120, 288);
    expect(a.side).toBe("top");
    expect(a.bottom).toBe(800 - (700 - 4));
    expect(b.bottom).toBe(a.bottom);
  });

  it("align end: правий край панелі збігається з правим краєм тригера", () => {
    const p = placePopover(trig(500, 100, 44), VP, 120, 176, "end");
    expect(p.width).toBe(176);
    expect(p.left + p.width).toBe(544);
  });

  it("align end: притискається до лівого й правого країв", () => {
    const l = placePopover(trig(0, 100, 44), VP, 120, 176, "end");
    expect(l.left).toBe(8);
    const r = placePopover(trig(990, 100, 44), VP, 120, 176, "end");
    expect(r.left + r.width).toBe(1000 - 8);
  });

  it("без align поведінка як раніше (лівий край)", () => {
    expect(placePopover(trig(100, 100, 44), VP, 120, 176).left).toBe(100);
  });
});
