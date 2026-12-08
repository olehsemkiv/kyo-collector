import { vi } from "vitest";
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
import { describe, expect, it } from "vitest";
import { compareCardsForTemplate, type PickedCard } from "./editor-state";
import { toPicked } from "./editor-queries";


const pc = (id: string, names: string | null, ids: string[] = names ? [names] : []): PickedCard => ({
  id,
  caption: id,
  image_path: "p",
  member_ids: ids,
  member_names: names,
});

describe("темплейти з юніт-картками", () => {
  it("сортування за підписом учасниць; уся група в кінці", () => {
    const sorted = [pc("w", null), pc("u", "Yeji, Yuna", ["1", "2"]), pc("s", "Yuna"), pc("r", "Ryujin")]
      .sort(compareCardsForTemplate)
      .map((c) => c.id);
    expect(sorted).toEqual(["r", "u", "s", "w"]);
  });
  it("toPicked мапить member_ids / member_names", () => {
    const p = toPicked({
      id: "1",
      caption: "c",
      image_path: "p",
      member_ids: ["a", "b"],
      member_names: "A, B",
      group_id: "g",
      group_name: "G",
      album_id: null,
      album_title: null,
    });
    expect(p).toEqual({ id: "1", caption: "c", image_path: "p", member_ids: ["a", "b"], member_names: "A, B" });
  });
});
