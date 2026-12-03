import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("відкидає порожні значення", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });
  it("останній радіус виграє", () => {
    expect(cn("rounded-control", "rounded-full")).toBe("rounded-full");
    expect(cn("rounded-control px-3", "rounded-panel")).toBe("px-3 rounded-panel");
    expect(cn("rounded-tile", "rounded-photo")).toBe("rounded-photo");
  });
  it("кольори токенів мерджаться між собою, але не зачіпають розмір тексту", () => {
    expect(cn("bg-surface", "bg-surface-2")).toBe("bg-surface-2");
    expect(cn("text-muted", "text-fg")).toBe("text-fg");
    expect(cn("text-muted text-sm", "text-fg")).toBe("text-sm text-fg");
    expect(cn("text-fg", "text-[13px]")).toBe("text-fg text-[13px]");
    expect(cn("border-line", "border-accent")).toBe("border-accent");
    expect(cn("border border-line", "border-accent")).toBe("border border-accent");
  });
  it("тіні токенів", () => {
    expect(cn("shadow-lift", "shadow-pop")).toBe("shadow-pop");
  });
  it("кастомні утиліти не видаляються", () => {
    expect(cn("interactive", "lift", "focus-visible:focus-ring")).toBe(
      "interactive lift focus-visible:focus-ring",
    );
  });
});
