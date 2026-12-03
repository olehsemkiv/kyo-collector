import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default function CardNotFound() {
  return (
    <PageHeader
      icon={SearchX}
      title="Картку не знайдено"
      actions={
        <Link href="/cards" className={buttonClasses({ variant: "secondary" })}>
          До моїх карток
        </Link>
      }
    />
  );
}
