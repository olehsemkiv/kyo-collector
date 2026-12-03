import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const state = vi.hoisted(() => ({
  form: { status: "idle" } as { status: string; message?: string; errors?: Record<string, string> },
}));
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useActionState: () => [state.form, () => {}, false],
}));
vi.mock("./actions", () => ({ updateProfile: async () => ({}), updateAvatarUrl: async () => ({}) }));

import { ProfileForm } from "./profile-form";

const profile = { id: "1", username: "ann", display_name: "Анна", avatar_url: null } as never;
const render = () => renderToStaticMarkup(h(ProfileForm, { profile }));

beforeEach(() => void (state.form = { status: "idle" }));

describe("ProfileForm", () => {
  it("поля мають name displayName/username і значення профілю", () => {
    const m = render();
    expect(m).toContain('name="displayName"');
    expect(m).toContain('name="username"');
    expect(m).toContain('value="Анна"');
    expect(m).toContain('value="ann"');
    expect(m).not.toContain('role="alert"');
    expect(m).not.toContain('role="status"');
  });
  it("успіх — InlineAlert role=status", () => {
    state.form = { status: "success", message: "Збережено" };
    const m = render();
    expect(m).toMatch(/role="status"[^>]*>[\s\S]*Збережено/);
  });
  it("помилка — InlineAlert role=alert", () => {
    state.form = { status: "error", message: "Збій" };
    expect(render()).toMatch(/role="alert"[^>]*>[\s\S]*Збій/);
  });
  it("помилки полів показуються", () => {
    state.form = { status: "error", errors: { username: "Зайнято" } };
    expect(render()).toContain("Зайнято");
  });
});

describe("settings: server actions", () => {
  it("actions.ts експортує updateProfile і updateAvatarUrl з 'use server'", () => {
    const src = readFileSync(join(process.cwd(), "src/app/(app)/settings/actions.ts"), "utf8");
    expect(src).toMatch(/^\s*["']use server["']/);
    expect(src).toMatch(/export async function updateProfile/);
    expect(src).toMatch(/export async function updateAvatarUrl/);
  });
});
