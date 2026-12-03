import { TemplatesGridView } from "@/components/templates/templates-grid-view";
import { resolveViewOwner } from "@/lib/auth/view-owner";
import { templatesBaseHref } from "@/lib/templates/links";

export async function UserTemplatesContent({ params }: { params: Promise<{ username: string }> }) {
  const ctx = await resolveViewOwner(
    { kind: "user", segment: (await params).username },
    templatesBaseHref,
  );
  return <TemplatesGridView ctx={ctx} scope="mine" />;
}
