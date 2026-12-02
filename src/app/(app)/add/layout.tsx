import { AddTabs } from "./add-tabs";

export default function AddLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-zinc-900">Додати</h1>
      <AddTabs />
      {children}
    </div>
  );
}
