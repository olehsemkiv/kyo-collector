import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { CatalogTabs } from "./catalog-tabs";

export default function CatalogLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <PageHeader icon={BookOpen} title="Каталог" />
      <div className="space-y-6">
        <CatalogTabs />
        {children}
      </div>
    </div>
  );
}
