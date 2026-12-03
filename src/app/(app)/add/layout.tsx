import { SquarePlus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { AddTabs } from "./add-tabs";

export default function AddLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <PageHeader icon={SquarePlus} title="Додати" />
      <div className="space-y-6">
        <AddTabs />
        {children}
      </div>
    </div>
  );
}
