import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default function GroupNotFound() {
  return (
    <PageHeader
      icon={SearchX}
      title="Групу або користувача не знайдено"
      actions={
        <Link href="/catalog" className={buttonClasses({ variant: "secondary" })}>
          До каталогу
        </Link>
      }
    />
  );
}
