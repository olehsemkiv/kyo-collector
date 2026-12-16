"use client";

import { usePathname } from "next/navigation";
import { PillTabs } from "@/components/ui/pill-tabs";

const TABS = [
  { href: "/add", label: "Нова картка" },
  { href: "/add/catalog", label: "Гурти, учасниці, альбоми" },
  { href: "/add/tags", label: "Теги" },
];

export function AddTabs() {
  const pathname = usePathname();
  return (
    <PillTabs
      aria-label="Розділи «Додати»"
      items={TABS.map((t) => ({ ...t, current: pathname === t.href }))}
    />
  );
}
