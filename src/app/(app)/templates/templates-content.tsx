import { TemplatesGridView } from "@/components/templates/templates-grid-view";
import { resolveViewOwner } from "@/lib/auth/view-owner";
import { templatesBaseHref } from "@/lib/templates/links";

export async function TemplatesContent() {
  const ctx = await resolveViewOwner({ kind: "me" }, templatesBaseHref);
  return <TemplatesGridView ctx={ctx} scope="mine" />;
}
