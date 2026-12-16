import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ChoiceChip } from "./choice-chip";
import { SelectMenu } from "./select-menu";
import { TagPicker } from "./tag-picker";
import { MAX_TAGS_PER_CARD } from "@/lib/cards/validation";

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SYS = [1, 2, 3, 4].map((n) => ({ id: uid(n), name: ["POB", "Альбом", "Івент", "Фансайн"][n - 1], is_system: true }));
const REST = Array.from({ length: 25 }, (_, i) => ({ id: uid(100 + i), name: `Тег ${String(i).padStart(2, "0")}`, is_system: false }));
const tags = [...REST, ...SYS];

/** TagPicker не має хуків, тож його можна викликати як функцію й обійти отримане дерево елементів. */
function find(node: ReactNode, type: unknown, out: ReactElement<Record<string, unknown>>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => find(n, type, out));
  else if (isValidElement(node)) {
    const el = node as ReactElement<Record<string, unknown>>;
    if (el.type === type) out.push(el);
    find(el.props.children as ReactNode, type, out);
  }
  return out;
}
const tree = (p: Partial<Parameters<typeof TagPicker>[0]>) =>
  TagPicker({ idPrefix: "t", name: "tagIds", tags, selected: [], ...p });
const menu = (t: ReactNode) => find(t, SelectMenu)[0].props as { onCommit: (v: string[]) => void; value: string[] };
const chips = (t: ReactNode) => find(t, ChoiceChip).map((c) => c.props as { value: string; onChange?: () => void; disabled?: boolean; checked?: boolean });

describe("TagPicker: збереження вибору при зміні «Інших тегів»", () => {
  it("керований режим: вибрані системні лишаються, решта замінюється", () => {
    const onChange = vi.fn();
    const sel = [uid(1), uid(3), uid(100)];
    menu(tree({ selected: sel, onChange })).onCommit([uid(101), uid(102)]);
    expect(onChange).toHaveBeenCalledWith([uid(1), uid(3), uid(101), uid(102)]);
  });
  it("порожній вибір «Інших» знімає лише їх", () => {
    const onChange = vi.fn();
    menu(tree({ selected: [uid(2), uid(100)], onChange })).onCommit([]);
    expect(onChange).toHaveBeenCalledWith([uid(2)]);
  });
  it("значення SelectMenu — лише не-основні вибрані; невідомий id ігнорується", () => {
    expect(menu(tree({ selected: [uid(1), uid(100), "ghost"], onChange: () => {} })).value).toEqual([uid(100)]);
  });
  it("режим фільтрів: onCommitRest отримує лише свою частину, onChange не викликається", () => {
    const onCommitRest = vi.fn();
    menu(tree({ selected: [uid(1), uid(100)], onCommitRest })).onCommit([uid(105)]);
    expect(onCommitRest).toHaveBeenCalledWith([uid(105)]);
  });
});

describe("TagPicker: ліміт тегів на картку", () => {
  const max = MAX_TAGS_PER_CARD;
  it("ліміт = 20", () => expect(max).toBe(20));
  it("на ліміті невибрані чипи вимкнені, вибрані — ні; клік на невибраний нічого не додає", () => {
    const onChange = vi.fn();
    const sel = [uid(1), ...REST.slice(0, max - 1).map((t) => t.id)];
    expect(sel).toHaveLength(max);
    const t = tree({ selected: sel, onChange, max });
    const cs = chips(t);
    expect(cs.find((c) => c.value === uid(1))!.disabled).toBe(false);
    for (const c of cs.filter((c) => c.value !== uid(1))) expect(c.disabled).toBe(true);
    cs.find((c) => c.value === uid(2))!.onChange!();
    expect(onChange).not.toHaveBeenCalled();
  });
  it("на ліміті вибраний чип можна зняти", () => {
    const onChange = vi.fn();
    const sel = [uid(1), ...REST.slice(0, max - 1).map((t) => t.id)];
    chips(tree({ selected: sel, onChange, max })).find((c) => c.value === uid(1))!.onChange!();
    expect(onChange.mock.calls[0][0]).toHaveLength(max - 1);
  });
  it("19 вибраних: чип додається, 20-й досягає ліміту", () => {
    const onChange = vi.fn();
    const sel = REST.slice(0, max - 1).map((t) => t.id);
    chips(tree({ selected: sel, onChange, max })).find((c) => c.value === uid(1))!.onChange!();
    expect(onChange.mock.calls[0][0]).toHaveLength(max);
  });
  it("SelectMenu «Інших» отримує maxSelected = ліміт мінус вибрані основні (понад ліміт вибрати не можна)", () => {
    const sel = [uid(1), uid(2)];
    const props = find(tree({ selected: sel, onChange: () => {}, max }), SelectMenu)[0].props as { maxSelected?: number };
    expect(props.maxSelected).toBe(max - 2);
  });
  it("без max немає й maxSelected", () => {
    const props = find(tree({ selected: [], onChange: () => {} }), SelectMenu)[0].props as { maxSelected?: number };
    expect(props.maxSelected).toBeUndefined();
  });
  it("без max ліміту немає", () => {
    const onChange = vi.fn();
    menu(tree({ selected: [], onChange })).onCommit(REST.map((t) => t.id));
    expect(onChange.mock.calls[0][0]).toHaveLength(REST.length);
  });
});
