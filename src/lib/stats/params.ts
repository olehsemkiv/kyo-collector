import { isUuid } from "@/lib/catalog/validation";
import type { RawSearchParams } from "@/lib/collection/params";

export type StatsParams = { groupId: string | null };

export function parseStatsParams(raw: RawSearchParams): StatsParams {
  const v = raw.group;
  const s = Array.isArray(v) ? v[0] : v;
  return { groupId: typeof s === "string" && isUuid(s) ? s.toLowerCase() : null };
}

/** Невідома (немає в колекції власника) група мовчки ігнорується. */
export function sanitizeStatsGroup(
  groupId: string | null,
  knownGroupIds: Set<string>,
): string | null {
  return groupId !== null && knownGroupIds.has(groupId) ? groupId : null;
}

export function statsHref(basePath: string, groupId: string | null): string {
  return groupId ? `${basePath}?group=${groupId}` : basePath;
}
