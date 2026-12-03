import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default function UserTemplateNotFound() {
  return (
    <PageHeader
      icon={SearchX}
      title="Темплейт або користувача не знайдено"
      actions={
        <Link href="/templates" className={buttonClasses({ variant: "secondary" })}>
          До моїх темплейтів
        </Link>
      }
    />
  );
}
