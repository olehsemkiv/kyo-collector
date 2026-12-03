import { CatalogTabs } from "./catalog-tabs";

export default function CatalogLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-zinc-900">Каталог</h1>
      <CatalogTabs />
      {children}
    </div>
  );
}
