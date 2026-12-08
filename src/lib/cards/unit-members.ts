import { UNIT_MAX, UNIT_MIN } from "./validation";

/** Увімкнення «Юніт-картка»: уже вибрана одиночна учасниця переходить у мультиселект. */
export function unitIdsOnEnable(memberId: string): string[] {
  return memberId ? [memberId] : [];
}

/** Вимкнення: рівно одна вибрана стає одиночною, інакше «вся група». */
export function memberIdOnDisable(unitIds: readonly string[]): string {
  return unitIds.length === 1 ? unitIds[0] : "";
}

/** Кнопка «Усі учасниці»: усі учасниці гурту (id у порядку списку), але не більше UNIT_MAX. */
export function allUnitIds(groupMembers: readonly { id: string }[]): string[] {
  return groupMembers.slice(0, UNIT_MAX).map((m) => m.id);
}

/** Підказка під мультиселектом. */
export function unitHint(selected: number): string {
  return selected < UNIT_MIN ? `Щонайменше ${UNIT_MIN} учасниці` : `Обрано: ${selected}`;
}

/** Якщо учасницю прибрали з каталогу, відкидаємо її id з вибору. */
export function pruneUnitIds(ids: readonly string[], groupMembers: readonly { id: string }[]): string[] {
  const known = new Set(groupMembers.map((m) => m.id));
  return ids.filter((id) => known.has(id));
}
