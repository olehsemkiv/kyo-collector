import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(p, "utf8");

describe("metadata у сторінках і layout (source)", () => {
  it("головна має абсолютний HOME_TITLE, не PAGE_TITLES", () => {
    const s = read("src/app/(app)/page.tsx");
    expect(s).toContain("title: HOME_TITLE");
  });
  it("root layout використовує ROOT_TITLE", () => {
    expect(read("src/app/layout.tsx")).toContain("title: ROOT_TITLE");
  });
  it("динамічні сторінки мають generateMetadata, а не статичний metadata", () => {
    for (const f of [
      "src/app/(app)/cards/[id]/page.tsx",
      "src/app/(app)/groups/[id]/page.tsx",
      "src/app/(app)/groups/[id]/stats/page.tsx",
      "src/app/(app)/templates/[id]/page.tsx",
      "src/app/(app)/templates/[id]/edit/page.tsx",
      "src/app/(app)/u/[username]/page.tsx",
      "src/app/(app)/u/[username]/collection/page.tsx",
      "src/app/(app)/u/[username]/groups/page.tsx",
      "src/app/(app)/u/[username]/groups/[id]/page.tsx",
      "src/app/(app)/u/[username]/groups/[id]/stats/page.tsx",
      "src/app/(app)/u/[username]/templates/[id]/page.tsx",
      "src/app/(app)/u/[username]/templates/page.tsx",
    ]) {
      const s = read(f);
      expect(s, f).toContain("generateMetadata");
      expect(s, f).not.toContain("export const metadata");
    }
  });
  it("generateMetadata не викликає requireUser/redirect", () => {
    expect(read("src/lib/metadata/resolvers.ts")).not.toMatch(/requireUser|redirect\(/);
    expect(read("src/lib/metadata/load.ts")).not.toMatch(/requireUser|redirect\(/);
  });
});
