import { createElement } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/components/card-image", () => ({
  CardImage: () => createElement("img", { alt: "" }),
}));

import { CardDetailImage } from "./card-detail-image";
import { CARD_DETAIL_LAYOUT } from "./card-detail-layout";

const dir = join(process.cwd(), "src/app/(app)/cards/[id]");

describe("CardDetailImage", () => {
  it("рамка-плитка до 18rem без lift", () => {
    const html = renderToStaticMarkup(createElement(CardDetailImage, { path: "x", alt: "a" }));
    for (const c of ["rounded-tile", "border-line", "bg-surface", "p-2", "max-w-[18rem]"]) {
      expect(html).toContain(c);
    }
    expect(html).not.toContain("lift");
  });

  it("спільна сітка 18rem; 22rem ніде не лишилось", () => {
    expect(CARD_DETAIL_LAYOUT).toContain("md:grid-cols-[18rem_1fr]");
    for (const f of ["card-author-panel.tsx", "card-detail-content.tsx"]) {
      expect(readFileSync(join(dir, f), "utf8")).not.toContain("22rem");
    }
  });
});
