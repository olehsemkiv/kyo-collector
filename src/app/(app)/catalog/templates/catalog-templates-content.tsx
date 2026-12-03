import Link from "next/link";
import { Plus } from "lucide-react";
import { TemplatesGridView } from "@/components/templates/templates-grid-view";
import { buttonClasses } from "@/components/ui/button";
import { resolveViewOwner } from "@/lib/auth/view-owner";
import { NEW_TEMPLATE_HREF, templatesBaseHref } from "@/lib/templates/links";

export async function CatalogTemplatesContent() {
  const ctx = await resolveViewOwner({ kind: "me" }, templatesBaseHref);
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link href={NEW_TEMPLATE_HREF} className={buttonClasses()}>
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          Новий темплейт
        </Link>
      </div>
      <TemplatesGridView ctx={ctx} scope="all" showHeading={false} />
    </div>
  );
}
