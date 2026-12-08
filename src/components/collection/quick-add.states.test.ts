// Стани QuickAdd (pending / success / error / «вже в колекції») без DOM: хуки React замінено мінімальним
// гарнесом, ActionMenu — заглушкою, що віддає свої props.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  slots: [] as unknown[],
  idx: 0,
  pending: false,
  tx: undefined as Promise<void> | undefined,
}));

vi.mock("react", async (orig) => {
  const actual = await orig<typeof import("react")>();
  return {
    ...actual,
    useState: (init: unknown) => {
      const i = h.idx++;
      if (!(i in h.slots)) h.slots[i] = init;
      return [h.slots[i], (v: unknown) => void (h.slots[i] = v)];
    },
    useRef: (init: unknown) => {
      const i = h.idx++;
      if (!(i in h.slots)) h.slots[i] = { current: init };
      return h.slots[i];
    },
    useId: () => ":r1:",
    useEffect: () => {},
    useTransition: () => [h.pending, (fn: () => Promise<void>) => {
      h.pending = true;
      h.tx = fn().finally(() => void (h.pending = false));
    }],
  };
});
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/action-menu", () => ({ ActionMenu: () => null }));
const { submit, announce } = vi.hoisted(() => ({ submit: vi.fn(), announce: vi.fn() }));
vi.mock("@/lib/a11y/announce", () => ({ announce }));
vi.mock("@/lib/collection/add-client", () => ({ submitAddToCollection: submit }));

import { QuickAdd } from "./quick-add";
import { ActionMenu } from "@/components/ui/action-menu";
import { StatusPhotoBadge } from "./status-badge";
import { ALREADY_IN_COLLECTION_MESSAGE } from "@/lib/cards/errors";

type El = { type: unknown; props: Record<string, unknown> } | null | false | string | El[];

function flat(node: unknown, out: { type: unknown; props: Record<string, unknown> }[] = []) {
  if (Array.isArray(node)) node.forEach((n) => flat(n, out));
  else if (node && typeof node === "object" && "props" in node) {
    const e = node as { type: unknown; props: Record<string, unknown> };
    out.push(e);
    flat(e.props.children, out);
  }
  return out;
}

const onAdded = vi.fn();
let withOnAdded = true;
function render() {
  h.idx = 0;
  const tree = QuickAdd({ cardId: "c1", caption: "Cap", onAdded: withOnAdded ? onAdded : undefined }) as unknown as El;
  const els = flat(tree);
  const menu = els.find((e) => e.type === ActionMenu);
  const alert = els.find((e) => e.props.role === "alert");
  const badge = els.find((e) => e.type === StatusPhotoBadge);
  const status = els.find((e) => e.props.role === "status");
  return { menu, alert, badge, status };
}
type Item = { key: string; onSelect: () => void };
const items = () => (render().menu!.props.items as Item[]);

beforeEach(() => {
  h.slots = [];
  h.idx = 0;
  h.pending = false;
  h.tx = undefined;
  submit.mockReset();
  refresh.mockReset();
  onAdded.mockReset();
  announce.mockReset();
  withOnAdded = true;
  vi.stubGlobal("document", { getElementById: () => null });
});

describe("QuickAdd: стани", () => {
  it("початок: меню з трьома пунктами, align=end, без alert/badge", () => {
    const r = render();
    expect(r.menu!.props.align).toBe("end");
    expect(r.menu!.props.disabled).toBe(false);
    expect((r.menu!.props.items as Item[]).map((i) => i.key)).toEqual(["have", "shipping", "wishlist"]);
    expect(r.alert).toBeUndefined();
    expect(r.badge).toBeUndefined();
  });

  it("pending: тригер disabled, виклик з cardId і статусом; повторний клік ігнорується", async () => {
    let resolve!: (v: unknown) => void;
    submit.mockReturnValue(new Promise((r) => (resolve = r)));
    const it0 = items();
    it0[1].onSelect();
    expect(render().menu!.props.disabled).toBe(true);
    it0[0].onSelect(); // busy
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith("c1", "shipping");
    resolve({ ok: true });
    await h.tx;
  });

  it("success з onAdded: батько показує статус, власного бейджа немає, оголошення через announce", async () => {
    submit.mockResolvedValue({ ok: true });
    items()[0].onSelect();
    await h.tx;
    const r = render();
    expect(r.badge).toBeUndefined();
    expect(r.status).toBeUndefined();
    expect(onAdded).toHaveBeenCalledWith("c1", "have");
    expect(announce).toHaveBeenCalledWith("Додано в колекцію: В наявності");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("success без onAdded: бейдж замість меню", async () => {
    withOnAdded = false;
    submit.mockResolvedValue({ ok: true });
    items()[0].onSelect();
    await h.tx;
    const r = render();
    expect(r.menu).toBeUndefined();
    expect(r.badge!.props.status).toBe("have");
    expect(r.badge!.props.label).toBe("У колекції");
    expect(String(r.badge!.props.className)).toContain("pointer-events-none");
    expect(r.status).toBeUndefined();
  });

  it("success для shipping без onAdded: без підпису «У колекції»", async () => {
    withOnAdded = false;
    submit.mockResolvedValue({ ok: true });
    items()[1].onSelect();
    await h.tx;
    expect(render().badge!.props.label).toBeUndefined();
  });

  it("error: role=alert з повідомленням, меню лишається, можна повторити, refresh не викликається", async () => {
    submit.mockResolvedValueOnce({ ok: false, message: "Збій", alreadyInCollection: false });
    items()[0].onSelect();
    await h.tx;
    const r = render();
    expect(r.alert!.props.children).toBe("Збій");
    expect(r.menu).toBeDefined();
    expect(r.menu!.props.disabled).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
    submit.mockResolvedValueOnce({ ok: true });
    items()[2].onSelect();
    await h.tx;
    expect(submit).toHaveBeenCalledTimes(2);
    expect(render().alert).toBeUndefined(); // помилку скинуто при новій спробі
  });

  it("«вже в колекції»: повідомлення і router.refresh()", async () => {
    submit.mockResolvedValue({ ok: false, message: ALREADY_IN_COLLECTION_MESSAGE, alreadyInCollection: true });
    items()[0].onSelect();
    await h.tx;
    expect(render().alert!.props.children).toBe(ALREADY_IN_COLLECTION_MESSAGE);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("фокус переноситься на посилання плитки ще до запиту", async () => {
    const focus = vi.fn();
    const link = { focus };
    vi.stubGlobal("document", {
      getElementById: () => ({ closest: () => ({ querySelector: (s: string) => (s === "a[href]" ? link : null) }) }),
    });
    submit.mockResolvedValue({ ok: true });
    items()[0].onSelect();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    await h.tx;
  });
});
