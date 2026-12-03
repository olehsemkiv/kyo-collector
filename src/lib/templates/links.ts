export const NEW_TEMPLATE_HREF = "/templates/new";
export const CATALOG_TEMPLATES_HREF = "/catalog/templates";

/** `/templates` для себе, інакше `/u/<username>/templates`. */
export function templatesBaseHref(username: string | null): string {
  return username ? `/u/${encodeURIComponent(username)}/templates` : "/templates";
}

export function templateHref(
  basePath: string,
  id: string,
  opts: { show?: "all" | "missing" } = {},
): string {
  return `${basePath}/${id}${opts.show === "missing" ? "?show=missing" : ""}`;
}

export function templateEditHref(id: string): string {
  return `/templates/${id}/edit`;
}
