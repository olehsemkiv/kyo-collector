import { describe, expect, it, vi } from "vitest";

vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn() }));

import { isPublicPath } from "./proxy";

describe("isPublicPath", () => {
  it("іконки, логін і auth публічні", () => {
    for (const p of ["/icon", "/apple-icon", "/login", "/auth", "/auth/callback"]) {
      expect(isPublicPath(p), p).toBe(true);
    }
  });
  it("решта ні", () => {
    for (const p of ["/icons", "/", "/cards", "/icon/x", "/apple-icons"]) {
      expect(isPublicPath(p), p).toBe(false);
    }
  });
});
