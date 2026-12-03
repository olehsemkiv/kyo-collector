import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default function UserGroupNotFound() {
  return (
    <PageHeader
      icon={SearchX}
      title="Гурт або користувача не знайдено"
      actions={
        <Link href="/catalog" className={buttonClasses({ variant: "secondary" })}>
          До каталогу
        </Link>
      }
    />
  );
}
