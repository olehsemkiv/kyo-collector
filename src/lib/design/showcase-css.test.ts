import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** Тіло `@utility <name> { ... }` із урахуванням вкладених дужок. */
function utility(name: string): string {
  const start = css.indexOf(`@utility ${name} {`);
  expect(start, `@utility ${name}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`@utility ${name} не закрито`);
}

/** Для кожного входження `needle` повертає заголовки блоків, що його охоплюють. */
function enclosing(body: string, needle: string): string[][] {
  const out: string[][] = [];
  for (let at = body.indexOf(needle); at !== -1; at = body.indexOf(needle, at + 1)) {
    const stack: string[] = [];
    let headStart = 0;
    for (let i = 0; i < at; i++) {
      if (body[i] === "{") {
        stack.push(body.slice(headStart, i).trim());
        headStart = i + 1;
      } else if (body[i] === "}") {
        stack.pop();
        headStart = i + 1;
      } else if (body[i] === ";") headStart = i + 1;
    }
    out.push(stack);
  }
  return out;
}

const NAMES = ["stage-bg", "stage-item", "stage-halo", "holo", "holo-idle"];

describe("сцена вітрини: утиліти", () => {
  it("всі утиліти існують", () => {
    for (const n of NAMES) expect(css).toContain(`@utility ${n} {`);
  });

  it("токени голограми й сцени існують", () => {
    for (const t of ["holo-1", "holo-2", "holo-3", "holo-shine", "stage-halo-color"]) {
      expect(css, t).toContain(`--${t}:`);
    }
  });

  it("нахил у спокої (rotate: var(--tilt) лише під prefers-reduced-motion: no-preference", () => {
    const body = utility("stage-item");
    const hits = enclosing(body, "rotate: var(--tilt");
    expect(hits).toHaveLength(1);
    expect(hits[0].some((h) => h.includes("prefers-reduced-motion: no-preference"))).toBe(true);
  });

  it("ховер-правила лише всередині @media (hover: hover)", () => {
    for (const n of ["stage-item", "holo", "stage-halo"]) {
      const body = utility(n);
      for (const stack of enclosing(body, ":hover")) {
        expect(stack.some((h) => h.includes("hover: hover")), `${n}: ${stack.join(" > ")}`).toBe(true);
      }
    }
  });

  it("переходи лише композиторних властивостей (без all, box-shadow, background)", () => {
    for (const n of NAMES) {
      const body = utility(n);
      for (const m of body.matchAll(/transition-property:\s*([^;]+);/g)) {
        for (const prop of m[1].split(",").map((s) => s.trim())) {
          expect(prop, `${n}: ${prop}`).toMatch(/^(rotate|translate|scale|opacity|transform)$/);
        }
      }
    }
  });

  it("рух (translate/scale/transform на ховері) лише без reduced motion", () => {
    const body = utility("stage-item");
    for (const needle of ["scale: 1.03", "transform: perspective"]) {
      for (const stack of enclosing(body, needle)) {
        expect(stack.some((h) => h.includes("prefers-reduced-motion: no-preference")), needle).toBe(true);
      }
    }
  });
});
