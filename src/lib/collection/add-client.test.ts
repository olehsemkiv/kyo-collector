import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { addToCollection } = vi.hoisted(() => ({ addToCollection: vi.fn() }));
vi.mock("@/app/(app)/cards/collection-actions", () => ({ addToCollection }));

import { ADD_FAILED_MESSAGE, submitAddToCollection } from "./add-client";
import { ALREADY_IN_COLLECTION_MESSAGE } from "@/lib/cards/errors";

beforeEach(() => {
  addToCollection.mockReset();
});

describe("submitAddToCollection", () => {
  it("надсилає cardId, status і quantity=1", async () => {
    addToCollection.mockResolvedValue({ status: "success" });
    const r = await submitAddToCollection("c1", "shipping");
    expect(r).toEqual({ ok: true });
    const fd = addToCollection.mock.calls[0][1] as FormData;
    expect(fd.get("cardId")).toBe("c1");
    expect(fd.get("status")).toBe("shipping");
    expect(fd.get("quantity")).toBe("1");
  });

  it("помилка сервера -> повідомлення", async () => {
    addToCollection.mockResolvedValue({ status: "error", message: "Ой" });
    expect(await submitAddToCollection("c1", "have")).toEqual({ ok: false, message: "Ой", alreadyInCollection: false });
  });

  it("дубль позначається alreadyInCollection", async () => {
    addToCollection.mockResolvedValue({ status: "error", message: ALREADY_IN_COLLECTION_MESSAGE });
    const r = await submitAddToCollection("c1", "have");
    expect(r).toMatchObject({ ok: false, alreadyInCollection: true });
  });

  it("помилка полів береться з errors", async () => {
    addToCollection.mockResolvedValue({ status: "error", errors: { status: "Некоректний статус" } });
    expect(await submitAddToCollection("c1", "have")).toMatchObject({ ok: false, message: "Некоректний статус" });
  });

  it("виняток -> «Не вдалося додати…»", async () => {
    addToCollection.mockImplementation(async () => {
      throw new Error("network");
    });
    expect(await submitAddToCollection("c1", "have")).toEqual({
      ok: false,
      message: ADD_FAILED_MESSAGE,
      alreadyInCollection: false,
    });
  });
});
