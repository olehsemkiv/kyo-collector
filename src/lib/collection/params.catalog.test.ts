import { describe, expect, it } from "vitest";
import {
  SORT_OPTIONS_CATALOG,
  filtersFromFormData,
  parseCollectionParams,
} from "./params";

describe("parseCollectionParams у режимі catalog", () => {
  it("ігнорує dup, status і sort=qty", () => {
    const f = parseCollectionParams({ dup: "1", status: "wishlist", sort: "qty" }, { mode: "catalog" });
    expect(f.dup).toBe(false);
    expect(f.status).toBe("owned");
    expect(f.sort).toBe("new");
  });
  it("лишає решту фільтрів і інші сортування", () => {
    const f = parseCollectionParams({ q: "ver", sort: "caption" }, { mode: "catalog" });
    expect(f.q).toBe("ver");
    expect(f.sort).toBe("caption");
  });
  it("режим колекції не змінився", () => {
    const f = parseCollectionParams({ dup: "1", status: "wishlist", sort: "qty" });
    expect(f).toMatchObject({ dup: true, status: "wishlist", sort: "qty" });
  });
  it("SORT_OPTIONS_CATALOG без qty", () => {
    expect(SORT_OPTIONS_CATALOG.some((o) => o.value === "qty")).toBe(false);
  });
  it("filtersFromFormData передає mode", () => {
    const fd = new FormData();
    fd.set("dup", "1");
    fd.set("sort", "qty");
    const f = filtersFromFormData(fd, { mode: "catalog" });
    expect(f.dup).toBe(false);
    expect(f.sort).toBe("new");
  });
});
