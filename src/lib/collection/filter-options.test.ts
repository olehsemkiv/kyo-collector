import { describe, expect, it } from "vitest";
import type { Album, Group, Member } from "@/lib/types/catalog";
import { buildFilterOptions } from "./filter-options";

const IVE = "11111111-1111-4111-8111-111111111111";
const SOLO = "22222222-2222-4222-8222-222222222222";
const M1 = "33333333-3333-4333-8333-333333333333";
const M2 = "44444444-4444-4444-8444-444444444444";
const MS = "55555555-5555-4555-8555-555555555555";
const A1 = "66666666-6666-4666-8666-666666666666";
const A2 = "77777777-7777-4777-8777-777777777777";
const A3 = "88888888-8888-4888-8888-888888888888";

const groups: Group[] = [
  { id: IVE, name: "IVE", kind: "group", created_by: null, created_at: "" },
  { id: SOLO, name: "Solo", kind: "solo", created_by: null, created_at: "" },
];
const members: Member[] = [
  { id: M1, group_id: IVE, name: "Yujin", photo_path: "m/yujin.webp", created_by: null },
  { id: M2, group_id: IVE, name: "Gaeul", photo_path: null, created_by: null },
  { id: MS, group_id: SOLO, name: "Solo", photo_path: "m/solo.webp", created_by: null },
];
const album = (id: string, title: string, year: number | null, cover: string | null): Album => ({
  id,
  group_id: IVE,
  title,
  year,
  release_date: year ? `${year}-01-01` : null,
  cover_path: cover,
  created_by: null,
});
const albums: Album[] = [
  album(A1, "Eleven", 2021, "a/eleven.webp"),
  album(A2, "Revive+", 2024, "a/revive.webp"),
  album(A3, "Empathy", null, null),
];
const facets = {
  groups: [
    { id: IVE, name: "IVE" },
    { id: SOLO, name: "Solo" },
  ],
  members: [
    { id: M1, name: "Yujin", group_id: IVE },
    { id: M2, name: "Gaeul", group_id: IVE },
    { id: MS, name: "Solo", group_id: SOLO },
  ],
  albums: [
    { id: A1, title: "Eleven", group_id: IVE, year: 2021, release_date: null },
    { id: A2, title: "Revive+", group_id: IVE, year: 2024, release_date: null },
    { id: A3, title: "Empathy", group_id: IVE, year: null, release_date: null },
  ],
};
const build = () => buildFilterOptions({ facets, groups, members, albums });

describe("buildFilterOptions", () => {
  it("зображення гурту: соло -> фото учасниці, гурт -> найновіша обкладинка", () => {
    const o = build();
    expect(o.groups.find((g) => g.value === SOLO)).toMatchObject({ kind: "solo", imagePath: "m/solo.webp" });
    expect(o.groups.find((g) => g.value === IVE)).toMatchObject({ kind: "group", imagePath: "a/revive.webp" });
  });

  it("зображення гурту не залежить від того, які альбоми є у фасетах; власне фото гурту — пріоритет", () => {
    const only = { ...facets, albums: [facets.albums[0]] };
    const o = buildFilterOptions({ facets: only, groups, members, albums });
    expect(o.groups.find((g) => g.value === IVE)?.imagePath).toBe("a/revive.webp");
    const withPhoto = buildFilterOptions({
      facets,
      groups: groups.map((g) => (g.id === IVE ? { ...g, photo_path: "g/ive.webp" } : g)),
      members,
      albums,
    });
    expect(withPhoto.groups.find((g) => g.value === IVE)?.imagePath).toBe("g/ive.webp");
  });

  it("учасниць соло-груп виключено, решта за іменем (uk)", () => {
    const o = build();
    expect(o.members.map((m) => m.label)).toEqual(["Gaeul", "Yujin"]);
    expect(o.members.every((m) => m.groupId === IVE)).toBe(true);
  });

  it("фото учасниці; без шляху -> null", () => {
    const o = build();
    expect(o.members.find((m) => m.value === M1)?.imagePath).toBe("m/yujin.webp");
    expect(o.members.find((m) => m.value === M2)?.imagePath).toBeNull();
  });

  it("альбоми: рік у description (порожньо без року), порядок — за релізом, обкладинки", () => {
    const o = build();
    const real = o.albums.filter((a) => a.kind !== "none" && a.groupId === IVE);
    expect(real.map((a) => a.label)).toEqual(["Revive+", "Eleven", "Empathy"]);
    expect(real.map((a) => a.description)).toEqual(["2024", "2021", ""]);
    expect(real.map((a) => a.imagePath)).toEqual(["a/revive.webp", "a/eleven.webp", null]);
  });

  it("«Інше» — перша опція кожного гурту, value none:<gid>", () => {
    const o = build();
    expect(o.albums.filter((a) => a.kind === "none")).toEqual([
      { value: `none:${IVE}`, label: "Інше", description: "без альбому", groupId: IVE, imagePath: null, kind: "none" },
      { value: `none:${SOLO}`, label: "Інше", description: "без альбому", groupId: SOLO, imagePath: null, kind: "none" },
    ]);
    const ive = o.albums.filter((a) => a.groupId === IVE);
    expect(ive[0].kind).toBe("none");
  });

  it("гурт без запису в каталозі -> kind group, без зображення", () => {
    const o = buildFilterOptions({
      facets: { groups: [{ id: IVE, name: "IVE" }], members: [], albums: [] },
      groups: [],
      members: [],
      albums: [],
    });
    expect(o.groups).toEqual([{ value: IVE, label: "IVE", kind: "group", imagePath: null }]);
  });

  it("не мутує вхідні фасети", () => {
    const copy = structuredClone(facets);
    build();
    expect(facets).toEqual(copy);
  });
});
