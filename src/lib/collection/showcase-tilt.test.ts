import { describe, expect, it, vi } from "vitest";
import {
  attachShowcaseTilt,
  pointerFraction,
  shouldTilt,
  type TiltWindow,
} from "./showcase-tilt";

const rect = { left: 100, top: 50, width: 200, height: 100 };

describe("pointerFraction", () => {
  it("центр і кути", () => {
    expect(pointerFraction(200, 100, rect)).toEqual({ x: 0.5, y: 0.5 });
    expect(pointerFraction(100, 50, rect)).toEqual({ x: 0, y: 0 });
    expect(pointerFraction(300, 150, rect)).toEqual({ x: 1, y: 1 });
  });
  it("затискає за межами", () => {
    expect(pointerFraction(-999, 9999, rect)).toEqual({ x: 0, y: 1 });
  });
  it("нульовий розмір -> центр, без NaN", () => {
    expect(
      pointerFraction(5, 5, { left: 0, top: 0, width: 0, height: 0 }),
    ).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe("shouldTilt", () => {
  it("лише миша + hover/fine + без reduced motion", () => {
    expect(shouldTilt("mouse", true, true)).toBe(true);
    expect(shouldTilt("touch", true, true)).toBe(false);
    expect(shouldTilt("pen", true, true)).toBe(false);
    expect(shouldTilt("mouse", false, true)).toBe(false);
    expect(shouldTilt("mouse", true, false)).toBe(false);
  });
});

function setup() {
  const mqs: {
    matches: boolean;
    addEventListener: ReturnType<typeof vi.fn>;
    removeEventListener: ReturnType<typeof vi.fn>;
  }[] = [];
  const win = {
    matchMedia: vi.fn(() => {
      const mq = {
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      mqs.push(mq);
      return mq;
    }),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    requestAnimationFrame: vi.fn(() => 1),
    cancelAnimationFrame: vi.fn(),
  };
  const root = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
  return { win, mqs, root };
}

describe("attachShowcaseTilt", () => {
  it("cleanup знімає всі слухачі, які додано", () => {
    const { win, mqs, root } = setup();
    const off = attachShowcaseTilt(
      root as unknown as HTMLElement,
      win as unknown as TiltWindow,
    );
    const types = root.addEventListener.mock.calls.map((c) => c[0]);
    expect(types).toEqual(
      expect.arrayContaining(["pointermove", "pointerleave", "pointercancel"]),
    );
    expect(win.addEventListener).toHaveBeenCalledWith(
      "scroll",
      expect.any(Function),
      expect.anything(),
    );
    for (const mq of mqs)
      expect(mq.addEventListener).toHaveBeenCalledWith(
        "change",
        expect.any(Function),
      );

    off();
    for (const [type, fn] of root.addEventListener.mock.calls) {
      expect(root.removeEventListener).toHaveBeenCalledWith(type, fn);
    }
    const [, scrollFn] = win.addEventListener.mock.calls[0];
    expect(win.removeEventListener).toHaveBeenCalledWith("scroll", scrollFn, {
      capture: true,
    });
    for (const mq of mqs) {
      const [, fn] = mq.addEventListener.mock.calls[0];
      expect(mq.removeEventListener).toHaveBeenCalledWith("change", fn);
    }
  });

  it("pointercancel і change matchMedia — той самий reset (знімає data-tilt)", () => {
    const { win, mqs, root } = setup();
    attachShowcaseTilt(
      root as unknown as HTMLElement,
      win as unknown as TiltWindow,
    );
    const li = {
      closest: () => li,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
      setAttribute: vi.fn(),
      removeAttribute: vi.fn(),
      style: { setProperty: vi.fn(), removeProperty: vi.fn() },
    };
    const handler = (t: string) =>
      root.addEventListener.mock.calls.find((c) => c[0] === t)![1];
    const move = () =>
      handler("pointermove")({
        pointerType: "mouse",
        target: li,
        clientX: 5,
        clientY: 5,
      });
    (root as unknown as { contains: () => boolean }).contains = () => true;

    move();
    expect(li.setAttribute).toHaveBeenCalledWith("data-tilt", "");
    handler("pointercancel")();
    expect(li.removeAttribute).toHaveBeenCalledTimes(1);

    move();
    mqs[0].addEventListener.mock.calls[0][1]();
    expect(li.removeAttribute).toHaveBeenCalledTimes(2);
  });
});
