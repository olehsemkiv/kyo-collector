import { describe, expect, it } from "vitest";
import { notFound, redirect } from "next/navigation";
import { actionErrorMessage, NETWORK_ERROR_MESSAGE } from "./action-error";

function thrown(fn: () => never): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  throw new Error("expected a throw");
}

describe("actionErrorMessage", () => {
  it("мережевий збій → повідомлення", () => {
    expect(actionErrorMessage(new TypeError("Failed to fetch"))).toBe(NETWORK_ERROR_MESSAGE);
    expect(actionErrorMessage("boom")).toBe(NETWORK_ERROR_MESSAGE);
  });

  it("redirect() і notFound() з дії віддає Next (кидає далі)", () => {
    const r = thrown(() => redirect("/cards/x"));
    expect(() => actionErrorMessage(r)).toThrow();
    const nf = thrown(() => notFound());
    expect(() => actionErrorMessage(nf)).toThrow();
  });
});
