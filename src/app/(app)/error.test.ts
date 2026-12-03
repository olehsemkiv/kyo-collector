import { isValidElement, type ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import AppError from "./error";

type P = Record<string, unknown> & { children?: unknown };

describe("(app)/error.tsx", () => {
  it("role=alert, кнопка «Спробувати ще раз» викликає retry", () => {
    const retry = vi.fn();
    const root = AppError({ retry }) as ReactElement<P>;
    expect(root.props.role).toBe("alert");
    const empty = root.props.children as ReactElement<P>;
    expect(empty.props.title).toBe("Не вдалося завантажити сторінку");
    const action = empty.props.action as ReactElement<P>;
    expect(isValidElement(action)).toBe(true);
    expect(action.props.children).toBe("Спробувати ще раз");
    (action.props.onClick as () => void)();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
