import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CatalogImage } from "./catalog-image";

const html = (props: Partial<Parameters<typeof CatalogImage>[0]>) =>
  renderToStaticMarkup(h(CatalogImage, { path: null, alt: "", sizes: "28px", ...props }));

describe("CatalogImage заглушка", () => {
  it('alt="" — aria-hidden, без role, літера з fallbackLabel', () => {
    const m = html({ fallbackLabel: "ive" });
    expect(m).toContain('aria-hidden="true"');
    expect(m).not.toContain("role=");
    expect(m).toContain(">I<");
  });
  it('alt="" без fallbackLabel — «?»', () => {
    expect(html({})).toContain(">?<");
  });
  it('alt="IVE" — role="img" і aria-label', () => {
    const m = html({ alt: "IVE" });
    expect(m).toContain('role="img"');
    expect(m).toContain('aria-label="IVE"');
    expect(m).not.toContain("aria-hidden");
    expect(m).toContain(">I<");
  });
});
