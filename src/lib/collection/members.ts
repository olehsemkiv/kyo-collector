import type { CardMember } from "@/lib/types/card";

/** jsonb-масив [{id, name}] з view (`members`) -> CardMember[]; сміття відкидається. */
export function parseMembers(raw: unknown): CardMember[] {
  if (!Array.isArray(raw)) return [];
  const out: CardMember[] = [];
  for (const m of raw) {
    if (m && typeof m === "object") {
      const { id, name } = m as Record<string, unknown>;
      if (typeof id === "string" && typeof name === "string" && id && name) out.push({ id, name });
    }
  }
  return out;
}
