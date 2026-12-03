import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMPLATE_LIMITS } from "./limits";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261213000000_templates.sql"),
  "utf8",
);

describe("TEMPLATE_LIMITS збігаються з міграцією", () => {
  it("розділи, картки, текст", () => {
    expect(sql).toContain(`position between 1 and ${TEMPLATE_LIMITS.sections})`);
    expect(sql).toContain(`position between 1 and ${TEMPLATE_LIMITS.cardsPerSection})`);
    expect(sql).toContain(`v_total > ${TEMPLATE_LIMITS.cardsTotal}`);
    expect(sql).toContain(`char_length(description) between 1 and ${TEMPLATE_LIMITS.description}`);
    expect(sql).toContain(`char_length(title) between 1 and ${TEMPLATE_LIMITS.title}`);
  });
});
