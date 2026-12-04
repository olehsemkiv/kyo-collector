import { beforeEach, describe, expect, it, vi } from "vitest";

const order: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  connection: vi.fn(async () => {
    order.push("connection");
  }),
}));
vi.mock("next/navigation", () => ({ unstable_rethrow: vi.fn() }));

import { safeTitle } from "./load";

beforeEach(() => {
  order.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("safeTitle", () => {
  it("успіх: { title }, connection до load", async () => {
    const load = vi.fn(async () => {
      order.push("load");
      return "Назва";
    });
    expect(await safeTitle(load, "Запасний")).toEqual({ title: "Назва" });
    expect(order).toEqual(["connection", "load"]);
  });

  it("null: «Не знайдено»", async () => {
    expect(await safeTitle(async () => null, "Запасний")).toEqual({ title: "Не знайдено" });
  });

  it("збій: запасний title", async () => {
    const load = async () => {
      throw new Error("db");
    };
    expect(await safeTitle(load, "Запасний")).toEqual({ title: "Запасний" });
  });
});

describe("safeTitle: unstable_rethrow", () => {
  it("кидок проходить через unstable_rethrow; його виняток не ковтається", async () => {
    const nav = await import("next/navigation");
    const err = new Error("NEXT_REDIRECT");
    vi.mocked(nav.unstable_rethrow).mockImplementationOnce((e) => {
      throw e;
    });
    await expect(
      safeTitle(async () => {
        throw err;
      }, "Запасний"),
    ).rejects.toBe(err);
    expect(nav.unstable_rethrow).toHaveBeenCalledWith(err);
  });

  it("порожній рядок — це валідний title, а не «Не знайдено»", async () => {
    expect(await safeTitle(async () => "", "Запасний")).toEqual({ title: "" });
  });

  it("збій: connection все одно викликано, console.error", async () => {
    await safeTitle(async () => {
      throw new Error("x");
    }, "F");
    expect(order).toEqual(["connection"]);
    expect(console.error).toHaveBeenCalled();
  });
});
