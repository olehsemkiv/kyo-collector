import Link from "next/link";
import { UserX } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default function ProfileNotFound() {
  return (
    <PageHeader
      icon={UserX}
      title="Користувача не знайдено"
      actions={
        <Link href="/" className={buttonClasses({ variant: "secondary" })}>
          На головну
        </Link>
      }
    />
  );
}
