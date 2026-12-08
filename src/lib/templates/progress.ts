import type { CollectionStatus } from "@/lib/collection/status";
import type { TemplateItem, TemplateSection } from "@/lib/types/template";

export type CardState = "have" | "shipping" | "wishlist" | "missing";
export type TemplateShow = "all" | "missing";

export function cardState(status: CollectionStatus | null | undefined): CardState {
  if (status === "have" || status === "shipping" || status === "wishlist") return status;
  return "missing";
}

export type Progress = {
  total: number;
  have: number;
  shipping: number;
  /** Лише `have`, `floor`. `null`, коли карток немає. */
  percent: number | null;
};

export function progressOf(have: number, shipping: number, total: number): Progress {
  return {
    total,
    have,
    shipping,
    percent: total > 0 ? Math.floor((have / total) * 100) : null,
  };
}

export function progress(statuses: (CollectionStatus | null | undefined)[]): Progress {
  let have = 0;
  let shipping = 0;
  for (const s of statuses) {
    if (s === "have") have++;
    else if (s === "shipping") shipping++;
  }
  return progressOf(have, shipping, statuses.length);
}

export type SectionView = {
  section: TemplateSection;
  cards: TemplateItem[];
  progress: Progress;
  /** Усі картки розділу «в наявності» (і розділ не порожній). */
  complete: boolean;
};

export type TemplateView = {
  sections: SectionView[];
  progress: Progress;
};

/**
 * Розділи за `position`, картки в них за `position`; прогрес розділів і загальний.
 * `show = missing` лишає в `cards` лише картки без `have` і без `shipping`.
 * Елементи з невідомим розділом ігноруються.
 */
export function buildTemplateView(
  sections: TemplateSection[],
  items: TemplateItem[],
  show: TemplateShow,
): TemplateView {
  const sorted = [...sections].sort((a, b) => a.position - b.position);
  const bySection = new Map<string, TemplateItem[]>();
  for (const s of sorted) bySection.set(s.id, []);
  for (const it of items) bySection.get(it.section_id)?.push(it);

  let have = 0;
  let shipping = 0;
  let total = 0;
  const views: SectionView[] = sorted.map((section) => {
    const all = (bySection.get(section.id) ?? []).sort((a, b) => a.position - b.position);
    const p = progress(all.map((c) => c.status));
    have += p.have;
    shipping += p.shipping;
    total += p.total;
    const cards =
      show === "missing"
        ? all.filter((c) => {
            const st = cardState(c.status);
            return st !== "have" && st !== "shipping";
          })
        : all;
    return { section, cards, progress: p, complete: p.total > 0 && p.have === p.total };
  });
  return { sections: views, progress: progressOf(have, shipping, total) };
}

/** Рядок учасниці під фото показуємо, лише якщо в розділі більше однієї учасниці (юніт-картка це вже гарантує). */
export function showsMemberLine(cards: { member_ids: string[] }[]): boolean {
  return new Set(cards.flatMap((c) => c.member_ids)).size > 1;
}

export function parseTemplateViewParams(raw: { show?: string | string[] }): { show: TemplateShow } {
  const v = Array.isArray(raw.show) ? raw.show[0] : raw.show;
  return { show: v === "missing" ? "missing" : "all" };
}

const STATE_LABEL: Record<CardState, string> = {
  have: "є",
  shipping: "в дорозі",
  wishlist: "бракує",
  missing: "бракує",
};

export function cardAriaLabel(caption: string, state: CardState): string {
  return `${caption} — ${STATE_LABEL[state]}`;
}
