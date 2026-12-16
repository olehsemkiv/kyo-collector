import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("./actions", () => ({ createCard: vi.fn(), updateCard: vi.fn() }));

import type { Album, Group, Member } from "@/lib/types/catalog";
import { CardForm } from "./card-form";

const G = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const A = "33333333-3333-4333-8333-333333333333";
const groups: Group[] = [
  { id: G, name: "IVE", kind: "group", created_by: null, created_at: "", photo_path: null },
];
const members: Member[] = [{ id: M, group_id: G, name: "Gaeul", photo_path: null, created_by: null }];
const albums: Album[] = [
  {
    id: A,
    group_id: G,
    title: "Eleven",
    year: 2021,
    release_date: "2021-12-01",
    cover_path: null,
    cover_color: null,
    created_by: null,
    created_at: "2021-12-01T00:00:00Z",
  },
];

const render = () =>
  renderToStaticMarkup(
    h(CardForm, { mode: "create", userId: "u1", groups, members, albums, tags: [] }),
  );
const trigger = (m: string, id: string) => m.match(new RegExp(`<button[^>]*id="[^"]*-${id}"[^>]*>`))![0];

describe("CardForm: кастомні селекти (розмітка)", () => {
  it("гурт, учасниця й альбом — combobox з aria-labelledby, без <select", () => {
    const m = render();
    expect(m).not.toContain("<select");
    for (const id of ["group", "member", "album"]) {
      const t = trigger(m, id);
      expect(t).toContain('role="combobox"');
      expect(t).toMatch(/aria-labelledby="[^"]*-label [^"]*"/);
    }
  });

  it("порожні значення: memberId і albumId — hidden з \"\"; groupId — без hidden", () => {
    const m = render();
    expect(m).toContain('<input type="hidden" name="memberId" value=""');
    expect(m).toContain('<input type="hidden" name="albumId" value=""');
    expect(m).not.toContain('name="groupId"');
    expect(m).toContain("Уся група");
  });

  it("учасниця й альбом вимкнені без гурту, тригер показує підказку", () => {
    const m = render();
    expect(trigger(m, "member")).toContain('disabled=""');
    expect(trigger(m, "album")).toContain('disabled=""');
    expect(m).toContain("Спершу оберіть групу");
  });
});

describe("CardForm: теги", () => {
  const tags = [
    { id: "44444444-4444-4444-8444-444444444444", name: "POB", is_system: true, created_by: null },
    { id: "55555555-5555-4555-8555-555555555555", name: "Dicon", is_system: false, created_by: null },
  ];
  const withTags = (initial?: Parameters<typeof CardForm>[0]["initial"]) =>
    renderToStaticMarkup(
      h(CardForm, { mode: "create", userId: "u1", groups, members, albums, tags, initial }),
    );

  it("основний тег — чип tagIds, решта — у полі «Інші теги…»", () => {
    const m = withTags();
    expect(m).toContain('name="tagIds"');
    expect(m).toMatch(/<button[^>]*id="[^"]*-tag-more"[^>]*role="combobox"|<button[^>]*role="combobox"[^>]*id="[^"]*-tag-more"/);
    expect(m).toContain("Інші теги…");
    expect(m).not.toContain("Прибрати тег");
  });
});
