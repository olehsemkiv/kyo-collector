import { renderToStaticMarkup } from "react-dom/server";
import { createElement as h } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));

import { FriendsMenuTrigger } from "./friends-menu-trigger";

const render = (placement: "sidebar" | "header") =>
  renderToStaticMarkup(h(FriendsMenuTrigger, { placement, friendUsernames: ["ann", "bob"], count: 2 }));

beforeEach(() => {
  state.pathname = "/";
});

describe("FriendsMenuTrigger", () => {
  for (const placement of ["sidebar", "header"] as const) {
    it(`${placement}: на сторінці друга — підсвітка і sr-only підказка`, () => {
      state.pathname = "/u/ann/collection";
      const m = render(placement);
      expect(m).toContain("bg-accent-soft");
      expect(m).toContain("переглядаєте профіль друга");
    });
    it(`${placement}: на /u/me і / — без підсвітки`, () => {
      for (const p of ["/u/me", "/u/me/groups", "/"]) {
        state.pathname = p;
        const m = render(placement);
        expect(m).not.toContain("bg-accent-soft");
        expect(m).not.toContain("переглядаєте");
      }
    });
  }
});
