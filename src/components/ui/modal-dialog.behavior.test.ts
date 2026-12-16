import { isValidElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dlg = { open: false, showModal: vi.fn(), close: vi.fn() };
let cleanup: (() => void) | void;
vi.mock("react", async (orig) => {
  const actual = await orig<typeof import("react")>();
  return {
    ...actual,
    useRef: () => ({ current: dlg }),
    useEffect: (fn: () => (() => void) | void) => {
      cleanup = fn();
    },
  };
});
import { ModalDialog } from "./modal-dialog";

type DialogProps = { onCancel: (e: { preventDefault: () => void }) => void; onClick: (e: { target: unknown; currentTarget: unknown }) => void; onPointerDown: (e: { target: unknown; currentTarget: unknown }) => void };
const mount = (p: Partial<Parameters<typeof ModalDialog>[0]> = {}) => {
  const onClose = vi.fn();
  const el = ModalDialog({ onClose, titleId: "t", children: null, ...p }) as ReactElement<DialogProps>;
  expect(isValidElement(el)).toBe(true);
  return { onClose, props: el.props };
};

beforeEach(() => {
  dlg.open = false;
  dlg.showModal.mockClear();
  dlg.close.mockClear();
  cleanup = undefined;
});

describe("ModalDialog: поведінка", () => {
  it("відкривається через showModal, коли open (типово)", () => {
    mount();
    expect(dlg.showModal).toHaveBeenCalledTimes(1);
  });
  it("open=false не відкриває; вже відкритий не відкривається вдруге", () => {
    mount({ open: false });
    expect(dlg.showModal).not.toHaveBeenCalled();
    dlg.open = true;
    mount();
    expect(dlg.showModal).not.toHaveBeenCalled();
  });
  it("open=false закриває відкритий діалог", () => {
    dlg.open = true;
    mount({ open: false });
    expect(dlg.close).toHaveBeenCalledTimes(1);
  });
  it("демонтаж закриває відкритий діалог (повернення фокуса), закритий — не чіпає", () => {
    dlg.open = true;
    mount();
    (cleanup as () => void)();
    expect(dlg.close).toHaveBeenCalledTimes(1);
    dlg.close.mockClear();
    dlg.open = false;
    (cleanup as () => void)();
    expect(dlg.close).not.toHaveBeenCalled();
  });
  it("Escape: preventDefault і onClose", () => {
    const { onClose, props } = mount();
    const preventDefault = vi.fn();
    props.onCancel({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it("busy: Escape і клік по затемненню не закривають, але Escape не закриває нативно", () => {
    const { onClose, props } = mount({ busy: true });
    const preventDefault = vi.fn();
    props.onCancel({ preventDefault });
    const self = {};
    props.onPointerDown({ target: self, currentTarget: self });
    props.onClick({ target: self, currentTarget: self });
    expect(preventDefault).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
  it("клік по затемненню (target = dialog) закриває; клік по вмісту — ні", () => {
    const { onClose, props } = mount();
    const self = {};
    props.onPointerDown({ target: {}, currentTarget: self });
    props.onClick({ target: {}, currentTarget: self });
    expect(onClose).not.toHaveBeenCalled();
    props.onPointerDown({ target: self, currentTarget: self });
    props.onClick({ target: self, currentTarget: self });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it("натискання всередині, відпускання на затемненні (виділення тексту) не закриває", () => {
    const { onClose, props } = mount();
    const self = {};
    props.onPointerDown({ target: {}, currentTarget: self });
    props.onClick({ target: self, currentTarget: self });
    expect(onClose).not.toHaveBeenCalled();
  });
});
