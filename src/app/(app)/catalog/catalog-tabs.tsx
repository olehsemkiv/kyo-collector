"use client";

import { usePathname } from "next/navigation";
import { PillTabs } from "@/components/ui/pill-tabs";

const TABS = [
  { href: "/catalog", label: "Картки" },
  { href: "/catalog/templates", label: "Темплейти" },
];

export function CatalogTabs() {
  const pathname = usePathname();
  return (
    <PillTabs
      aria-label="Розділи каталогу"
      items={TABS.map((t) => ({ ...t, current: pathname === t.href }))}
    />
  );
}
