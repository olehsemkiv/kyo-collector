import { describe, expect, it } from "vitest";
import {
  COLLECTION_STATUSES,
  COUNTED_STATUSES,
  STATUS_LABELS,
  isCollectionStatus,
  statusFilterValues,
} from "./status";

describe("status", () => {
  it("isCollectionStatus", () => {
    expect(isCollectionStatus("have")).toBe(true);
    for (const bad of ["HAVE", "", "owned", " have", null, undefined, 1]) {
      expect(isCollectionStatus(bad), String(bad)).toBe(false);
    }
  });
  it("statusFilterValues: owned = have + shipping, інші — один статус", () => {
    expect(statusFilterValues("owned")).toEqual(["have", "shipping"]);
    expect(statusFilterValues("have")).toEqual(["have"]);
    expect(statusFilterValues("shipping")).toEqual(["shipping"]);
    expect(statusFilterValues("wishlist")).toEqual(["wishlist"]);
  });
  it("лише «В наявності» рахується в статистиці", () => {
    expect([...COUNTED_STATUSES]).toEqual(["have"]);
  });
  it("кожен статус має мітку", () => {
    for (const s of COLLECTION_STATUSES) expect(STATUS_LABELS[s]).toBeTruthy();
  });
});
