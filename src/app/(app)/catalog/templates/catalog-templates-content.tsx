import Link from "next/link";
import { TemplatesGridView } from "@/components/templates/templates-grid-view";
import { resolveViewOwner } from "@/lib/auth/view-owner";
import { NEW_TEMPLATE_HREF, templatesBaseHref } from "@/lib/templates/links";

export async function CatalogTemplatesContent() {
  const ctx = await resolveViewOwner({ kind: "me" }, templatesBaseHref);
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link
          href={NEW_TEMPLATE_HREF}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
        >
          Новий темплейт
        </Link>
      </div>
      <TemplatesGridView ctx={ctx} scope="all" showHeading={false} />
    </div>
  );
}
