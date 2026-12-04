import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canFeature, SHOWCASE_LIMIT } from "./showcase";

describe("showcase", () => {
  it("canFeature: лише have", () => {
    expect(canFeature("have")).toBe(true);
    expect(canFeature("shipping")).toBe(false);
    expect(canFeature("wishlist")).toBe(false);
    expect(canFeature(null)).toBe(false);
  });

  it("SHOWCASE_LIMIT збігається з міграцією", () => {
    expect(SHOWCASE_LIMIT).toBe(4);
    const sql = readFileSync(
      join(process.cwd(), "supabase/migrations/20261216000000_profile_rework.sql"),
      "utf8",
    );
    expect(sql).toMatch(new RegExp(`>= ${SHOWCASE_LIMIT}\\b`));
  });
});
