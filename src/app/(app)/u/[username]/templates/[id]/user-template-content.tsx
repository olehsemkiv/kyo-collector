import { notFound } from "next/navigation";
import { TemplateView } from "@/components/templates/template-view";
import { resolveViewOwner } from "@/lib/auth/view-owner";
import { isUuid } from "@/lib/catalog/validation";
import type { RawSearchParams } from "@/lib/collection/params";
import { templatesBaseHref } from "@/lib/templates/links";

export async function UserTemplateContent({
  params,
  searchParams,
}: {
  params: Promise<{ username: string; id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { username, id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await resolveViewOwner({ kind: "user", segment: username }, templatesBaseHref);
  return <TemplateView templateId={id.toLowerCase()} ctx={ctx} rawParams={await searchParams} />;
}
