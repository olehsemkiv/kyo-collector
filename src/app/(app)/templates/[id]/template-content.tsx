import { notFound } from "next/navigation";
import { TemplateView } from "@/components/templates/template-view";
import { resolveViewOwner } from "@/lib/auth/view-owner";
import { isUuid } from "@/lib/catalog/validation";
import type { RawSearchParams } from "@/lib/collection/params";
import { templatesBaseHref } from "@/lib/templates/links";

export async function TemplateContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await resolveViewOwner({ kind: "me" }, templatesBaseHref);
  return <TemplateView templateId={id.toLowerCase()} ctx={ctx} rawParams={await searchParams} />;
}
