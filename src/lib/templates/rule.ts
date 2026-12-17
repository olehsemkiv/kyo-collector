import { compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { isUuid } from "@/lib/catalog/validation";
import { validateTitleDescription } from "@/lib/templates/validation";
import type { GroupKind } from "@/lib/types/catalog";

/**
 * Правило динамічного темплейту (етап 24) — чиста логіка без React і БД.
 * Підбір карток робить SQL (`template_rule_match`); тут — форма, перевірка, попередження, опис.
 */

/** Ліміти правила. Джерело правди — check-обмеження в міграції `…22_dynamic_templates.sql` (тест звіряє числа). */
export const TEMPLATE_RULE_LIMITS = {
  members: 50,
  albums: 100,
  tags: 20,
  /** Максимум карток у динамічному темплейті (max-rows Supabase). */
  cardsTotal: 1000,
  /** Скільки карток тягне живий перегляд у формі. */
  previewCards: 60,
} as const;

/** Значення пункту «Інше» (картки без альбому) у мультиселектах альбомів. */
export const NO_ALBUM_VALUE = "none";

export type AlbumMode = "all" | "only";

export type TemplateRule = {
  /** Порожньо — гурт ще не обрано (або видалений). */
  groupId: string;
  /** [] — усі учасниці. */
  memberIds: string[];
  /** `all`: усі альбоми (з `excludeAlbum*`); `only`: лише вибрані (`albumIds` + `albumNone`). */
  albumMode: AlbumMode;
  albumIds: string[];
  albumNone: boolean;
  excludeAlbumIds: string[];
  excludeAlbumNone: boolean;
  /** Будь-який із цих; [] — без обмеження. */
  tagIds: string[];
  /** Жодного з цих. */
  excludeTagIds: string[];
};

export type RuleFormState = {
  title: string;
  description: string;
  rule: TemplateRule;
};

/** Колонки `templates` із правилом. */
export type RuleRow = {
  rule_group_id: string | null;
  rule_member_ids: string[] | null;
  rule_album_ids: string[] | null;
  rule_album_none: boolean | null;
  rule_exclude_album_ids: string[] | null;
  rule_exclude_album_none: boolean | null;
  rule_tag_ids: string[] | null;
  rule_exclude_tag_ids: string[] | null;
};

/** Аргументи RPC `template_rule_items` / `save_dynamic_template` (без `p_owner`, `p_id`, назви). */
export type RuleRpcArgs = {
  p_group_id: string | null;
  p_member_ids: string[];
  p_album_ids: string[];
  p_album_none: boolean;
  p_exclude_album_ids: string[];
  p_exclude_album_none: boolean;
  p_tag_ids: string[];
  p_exclude_tag_ids: string[];
};

export const emptyRule = (): TemplateRule => ({
  groupId: "",
  memberIds: [],
  albumMode: "all",
  albumIds: [],
  albumNone: false,
  excludeAlbumIds: [],
  excludeAlbumNone: false,
  tagIds: [],
  excludeTagIds: [],
});

export const emptyRuleState = (): RuleFormState => ({ title: "", description: "", rule: emptyRule() });

/** Унікальні значення в першому порядку появи. */
const uniq = (ids: readonly string[]): string[] => [...new Set(ids)];

const normIds = (ids: readonly string[] | null | undefined): string[] =>
  uniq((ids ?? []).map((x) => x.toLowerCase()));

/** Режим альбомів випливає з даних: «Лише вибрані», якщо вибрано альбом або «Інше». */
export function albumModeOf(row: { albumIds: readonly string[]; albumNone: boolean }): AlbumMode {
  return row.albumIds.length > 0 || row.albumNone ? "only" : "all";
}

export function ruleFromRow(row: RuleRow): TemplateRule {
  const albumIds = normIds(row.rule_album_ids);
  const albumNone = row.rule_album_none === true;
  return {
    groupId: row.rule_group_id?.toLowerCase() ?? "",
    memberIds: normIds(row.rule_member_ids),
    albumMode: albumModeOf({ albumIds, albumNone }),
    albumIds,
    albumNone,
    excludeAlbumIds: normIds(row.rule_exclude_album_ids),
    excludeAlbumNone: row.rule_exclude_album_none === true,
    tagIds: normIds(row.rule_tag_ids),
    excludeTagIds: normIds(row.rule_exclude_tag_ids),
  };
}

/** У режимі `all` включення альбомів порожні, у `only` — виключення (вони взаємовиключні в БД). */
export function ruleToRpcArgs(rule: TemplateRule): RuleRpcArgs {
  const only = rule.albumMode === "only";
  return {
    p_group_id: rule.groupId ? rule.groupId.toLowerCase() : null,
    p_member_ids: normIds(rule.memberIds),
    p_album_ids: only ? normIds(rule.albumIds) : [],
    p_album_none: only ? rule.albumNone : false,
    p_exclude_album_ids: only ? [] : normIds(rule.excludeAlbumIds),
    p_exclude_album_none: only ? false : rule.excludeAlbumNone,
    p_tag_ids: normIds(rule.tagIds),
    p_exclude_tag_ids: normIds(rule.excludeTagIds),
  };
}

/** Зміна гурту скидає учасниць і альбоми (вони прив'язані до гурту); теги лишаються. */
export function setRuleGroup(rule: TemplateRule, groupId: string): TemplateRule {
  if (groupId === rule.groupId) return rule;
  return {
    ...rule,
    groupId,
    memberIds: [],
    albumMode: "all",
    albumIds: [],
    albumNone: false,
    excludeAlbumIds: [],
    excludeAlbumNone: false,
  };
}

/** Перемикання режиму переносить вибір у інший список (включення ↔ виключення): обидва ніколи не заповнені. */
export function setAlbumMode(rule: TemplateRule, mode: AlbumMode): TemplateRule {
  if (mode === rule.albumMode) return rule;
  if (mode === "only") {
    return {
      ...rule,
      albumMode: "only",
      albumIds: rule.excludeAlbumIds,
      albumNone: rule.excludeAlbumNone,
      excludeAlbumIds: [],
      excludeAlbumNone: false,
    };
  }
  return {
    ...rule,
    albumMode: "all",
    excludeAlbumIds: rule.albumIds,
    excludeAlbumNone: rule.albumNone,
    albumIds: [],
    albumNone: false,
  };
}

/** Вибір пунктів мультиселекта альбомів (`none` = «Інше») у поточному режимі. */
export function albumSelection(rule: TemplateRule): string[] {
  const ids = rule.albumMode === "only" ? rule.albumIds : rule.excludeAlbumIds;
  const none = rule.albumMode === "only" ? rule.albumNone : rule.excludeAlbumNone;
  return none ? [NO_ALBUM_VALUE, ...ids] : [...ids];
}

export function setAlbumSelection(rule: TemplateRule, values: readonly string[]): TemplateRule {
  const none = values.includes(NO_ALBUM_VALUE);
  const ids = uniq(values.filter((v) => v !== NO_ALBUM_VALUE));
  return rule.albumMode === "only"
    ? { ...rule, albumIds: ids, albumNone: none }
    : { ...rule, excludeAlbumIds: ids, excludeAlbumNone: none };
}

/** Теги: тег не може бути в обох списках — додавання в один прибирає з іншого. */
export function setIncludeTags(rule: TemplateRule, ids: readonly string[]): TemplateRule {
  const tagIds = uniq(ids);
  return { ...rule, tagIds, excludeTagIds: rule.excludeTagIds.filter((t) => !tagIds.includes(t)) };
}

export function setExcludeTags(rule: TemplateRule, ids: readonly string[]): TemplateRule {
  const excludeTagIds = uniq(ids);
  return { ...rule, excludeTagIds, tagIds: rule.tagIds.filter((t) => !excludeTagIds.includes(t)) };
}

/** Помилки правила українською (порожній список — правило коректне). */
export function validateRule(rule: TemplateRule, opts: { groupKind?: GroupKind | null } = {}): string[] {
  const errors: string[] = [];
  if (!rule.groupId) errors.push("Оберіть гурт");
  if (opts.groupKind === "solo" && rule.memberIds.length > 0) {
    errors.push("Для соло-виконавця учасниць обирати не можна");
  }
  if (rule.albumMode === "only" && rule.albumIds.length === 0 && !rule.albumNone) {
    errors.push("Оберіть хоча б один альбом або «Інше»");
  }
  if (rule.tagIds.some((t) => rule.excludeTagIds.includes(t))) {
    errors.push("Тег не може бути одночасно у «Будь-який із тегів» і «Без тегів»");
  }
  if (rule.memberIds.length > TEMPLATE_RULE_LIMITS.members) {
    errors.push(`Учасниць не більше ${TEMPLATE_RULE_LIMITS.members}`);
  }
  const albums = rule.albumMode === "only" ? rule.albumIds : rule.excludeAlbumIds;
  if (albums.length > TEMPLATE_RULE_LIMITS.albums) {
    errors.push(`Альбомів не більше ${TEMPLATE_RULE_LIMITS.albums}`);
  }
  if (rule.tagIds.length > TEMPLATE_RULE_LIMITS.tags || rule.excludeTagIds.length > TEMPLATE_RULE_LIMITS.tags) {
    errors.push(`Тегів у кожному списку не більше ${TEMPLATE_RULE_LIMITS.tags}`);
  }
  return errors;
}

const RULE_KEYS = [
  "groupId",
  "memberIds",
  "albumMode",
  "albumIds",
  "albumNone",
  "excludeAlbumIds",
  "excludeAlbumNone",
  "tagIds",
  "excludeTagIds",
] as const;

export type ValidDynamicPayload = { title: string; description: string | null; rule: TemplateRule };

export type DynamicPayloadValidation =
  | { ok: true; data: ValidDynamicPayload }
  | { ok: false; errors: string[] };

/** Читає масив uuid із довільного значення: не-масив / не-uuid -> помилка; нижній регістр, без дублікатів. */
function readUuids(value: unknown, label: string, errors: string[]): string[] {
  if (!Array.isArray(value)) {
    errors.push(`${label}: некоректні дані`);
    return [];
  }
  const out: string[] = [];
  for (const v of value) {
    if (typeof v !== "string" || !isUuid(v)) {
      errors.push(`${label}: некоректне значення`);
      return [];
    }
    out.push(v.toLowerCase());
  }
  return uniq(out);
}

/** Сервер не довіряє клієнту: форма payload, uuid (проти ін'єкцій), ліміти, нормалізація. */
export function validateDynamicPayload(raw: unknown): DynamicPayloadValidation {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ["Некоректні дані"] };
  }
  const r = raw as Record<string, unknown>;
  const errors: string[] = [];
  for (const k of Object.keys(r)) {
    if (k !== "title" && k !== "description" && k !== "rule") errors.push(`Зайве поле: ${k}`);
  }
  const { title, description } = validateTitleDescription(r, errors);

  const rr = r.rule;
  if (typeof rr !== "object" || rr === null || Array.isArray(rr)) {
    errors.push("Правило: некоректні дані");
    return { ok: false, errors };
  }
  const x = rr as Record<string, unknown>;
  for (const k of Object.keys(x)) {
    if (!(RULE_KEYS as readonly string[]).includes(k)) errors.push(`Правило: зайве поле ${k}`);
  }

  let groupId = "";
  if (typeof x.groupId === "string" && isUuid(x.groupId)) groupId = x.groupId.toLowerCase();
  else errors.push("Оберіть гурт");

  let albumMode: AlbumMode = "all";
  if (x.albumMode === "all" || x.albumMode === "only") albumMode = x.albumMode;
  else errors.push("Правило: некоректний режим альбомів");

  for (const k of ["albumNone", "excludeAlbumNone"] as const) {
    if (typeof x[k] !== "boolean") errors.push(`Правило: некоректне значення ${k}`);
  }

  const rule: TemplateRule = {
    groupId,
    memberIds: readUuids(x.memberIds, "Учасниці", errors),
    albumMode,
    albumIds: readUuids(x.albumIds, "Альбоми", errors),
    albumNone: x.albumNone === true,
    excludeAlbumIds: readUuids(x.excludeAlbumIds, "Альбоми «крім»", errors),
    excludeAlbumNone: x.excludeAlbumNone === true,
    tagIds: readUuids(x.tagIds, "Теги", errors),
    excludeTagIds: readUuids(x.excludeTagIds, "Теги «без»", errors),
  };
  // Режими взаємовиключні: зайвий список із клієнта відкидаємо, а не вважаємо помилкою.
  const args = ruleToRpcArgs(rule);
  const normalized: TemplateRule = {
    ...rule,
    albumIds: args.p_album_ids,
    albumNone: args.p_album_none,
    excludeAlbumIds: args.p_exclude_album_ids,
    excludeAlbumNone: args.p_exclude_album_none,
  };
  for (const e of validateRule(normalized)) if (!errors.includes(e)) errors.push(e);

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: { title, description, rule: normalized } };
}

// ----- Каталог і попередження про видалене -----

export type RuleCatalog = {
  groups: readonly { id: string; name: string }[];
  members: readonly { id: string; name: string; group_id: string }[];
  albums: readonly {
    id: string;
    title: string;
    group_id: string;
    year: number | null;
    release_date?: string | null;
  }[];
  tags: readonly { id: string; name: string }[];
};

export type MissingRef = { kind: "member" | "album" | "tag"; role: "include" | "exclude"; id: string };

export type RuleWarnings = { groupMissing: boolean; missing: MissingRef[] };

/**
 * Посилання правила на видалене. Учасниця чи альбом, що тепер належить іншому гурту (ручний SQL),
 * теж вважається видаленою. Без гурту решту не перевіряємо: вони втрачають зміст.
 */
export function ruleWarnings(rule: TemplateRule, catalog: RuleCatalog): RuleWarnings {
  if (!rule.groupId) return { groupMissing: false, missing: [] };
  const groupMissing = !catalog.groups.some((g) => g.id === rule.groupId);
  const tags = new Set(catalog.tags.map((t) => t.id));
  const missing: MissingRef[] = [];
  // Учасниці й альбоми залежать від гурту; теги — ні (перевіряються завжди).
  if (!groupMissing) {
    const members = new Set(catalog.members.filter((m) => m.group_id === rule.groupId).map((m) => m.id));
    const albums = new Set(catalog.albums.filter((a) => a.group_id === rule.groupId).map((a) => a.id));
    for (const id of rule.memberIds) if (!members.has(id)) missing.push({ kind: "member", role: "include", id });
    for (const id of rule.albumIds) if (!albums.has(id)) missing.push({ kind: "album", role: "include", id });
    for (const id of rule.excludeAlbumIds) if (!albums.has(id)) missing.push({ kind: "album", role: "exclude", id });
  }
  for (const id of rule.tagIds) if (!tags.has(id)) missing.push({ kind: "tag", role: "include", id });
  for (const id of rule.excludeTagIds) if (!tags.has(id)) missing.push({ kind: "tag", role: "exclude", id });
  return { groupMissing, missing };
}

export const hasRuleWarnings = (w: RuleWarnings): boolean => w.groupMissing || w.missing.length > 0;

/** Короткий опис видаленого для попередження: «тег (видалено)». */
export function describeMissing(w: RuleWarnings): string[] {
  const out: string[] = [];
  if (w.groupMissing) out.push("гурт");
  const kinds = { member: "учасниця", album: "альбом", tag: "тег" } as const;
  for (const m of w.missing) out.push(kinds[m.kind]);
  return out;
}

/** Стан форми редагування з правила: видалені посилання прибираються, `dropped` — що саме. */
export function ruleFormFromTemplate(
  template: { title: string; description: string | null; rule: TemplateRule },
  catalog: RuleCatalog,
): { state: RuleFormState; dropped: RuleWarnings } {
  const rule = template.rule;
  const dropped = ruleWarnings(rule, catalog);
  const base = { title: template.title, description: template.description ?? "" };
  const tagsOk = new Set(catalog.tags.map((t) => t.id));
  if (dropped.groupMissing) {
    return {
      state: {
        ...base,
        rule: {
          ...emptyRule(),
          tagIds: rule.tagIds.filter((id) => tagsOk.has(id)),
          excludeTagIds: rule.excludeTagIds.filter((id) => tagsOk.has(id)),
        },
      },
      dropped,
    };
  }
  const gone = (kind: MissingRef["kind"], role: MissingRef["role"]) =>
    new Set(dropped.missing.filter((m) => m.kind === kind && m.role === role).map((m) => m.id));
  const keep = (ids: string[], bad: Set<string>) => ids.filter((id) => !bad.has(id));
  const cleaned: TemplateRule = {
    ...rule,
    memberIds: keep(rule.memberIds, gone("member", "include")),
    albumIds: keep(rule.albumIds, gone("album", "include")),
    excludeAlbumIds: keep(rule.excludeAlbumIds, gone("album", "exclude")),
    tagIds: rule.tagIds.filter((id) => tagsOk.has(id)),
    excludeTagIds: rule.excludeTagIds.filter((id) => tagsOk.has(id)),
  };
  // Режим «Лише вибрані» без жодного вибору після прибирання → «Усі альбоми».
  const mode = cleaned.albumMode === "only" && cleaned.albumIds.length === 0 && !cleaned.albumNone ? "all" : cleaned.albumMode;
  return { state: { ...base, rule: { ...cleaned, albumMode: mode } }, dropped };
}

// ----- Опис правила -----

export type RuleChip = { label: string; tone: "include" | "exclude" | "missing" };

const byUk = (a: string, b: string) => a.localeCompare(b, "uk");

/** Чипи правила: гурт, учасниці, альбоми, теги. Виключення — з префіксом «крім» / «без»; видалене — `missing`. */
export function describeRuleChips(rule: TemplateRule, catalog: RuleCatalog): RuleChip[] {
  const chips: RuleChip[] = [];
  const group = catalog.groups.find((g) => g.id === rule.groupId);
  if (!rule.groupId) return chips;
  if (!group) {
    chips.push({ label: "Гурт (видалено)", tone: "missing" });
    return chips;
  }
  chips.push({ label: group.name, tone: "include" });

  // Учасниці за алфавітом
  if (rule.memberIds.length === 0) chips.push({ label: "Усі учасниці", tone: "include" });
  else {
    const found: string[] = [];
    let gone = 0;
    for (const id of rule.memberIds) {
      const m = catalog.members.find((x) => x.id === id && x.group_id === rule.groupId);
      if (m) found.push(m.name);
      else gone++;
    }
    for (const n of found.sort(byUk)) chips.push({ label: n, tone: "include" });
    for (let i = 0; i < gone; i++) chips.push({ label: "учасниця (видалено)", tone: "missing" });
  }

  // Альбоми: від новіших
  const albumChips = (ids: readonly string[], none: boolean, prefix: string, tone: RuleChip["tone"]) => {
    const found = ids
      .map((id) => catalog.albums.find((a) => a.id === id && a.group_id === rule.groupId))
      .filter((a): a is RuleCatalog["albums"][number] => a !== undefined)
      .map((a) => ({ ...a, release_date: a.release_date ?? null }))
      .sort(compareAlbumsByRelease);
    for (const a of found) chips.push({ label: `${prefix}${a.title}`, tone });
    for (let i = 0; i < ids.length - found.length; i++) chips.push({ label: "альбом (видалено)", tone: "missing" });
    if (none) chips.push({ label: `${prefix}Інше`, tone });
  };
  if (rule.albumMode === "only") albumChips(rule.albumIds, rule.albumNone, "", "include");
  else {
    chips.push({ label: "Усі альбоми", tone: "include" });
    albumChips(rule.excludeAlbumIds, rule.excludeAlbumNone, "крім ", "exclude");
  }

  // Теги за назвою
  const tagChips = (ids: readonly string[], prefix: string, tone: RuleChip["tone"]) => {
    const found = ids
      .map((id) => catalog.tags.find((t) => t.id === id)?.name)
      .filter((n): n is string => n !== undefined)
      .sort(byUk);
    for (const n of found) chips.push({ label: `${prefix}${n}`, tone });
    for (let i = 0; i < ids.length - found.length; i++) chips.push({ label: "тег (видалено)", tone: "missing" });
  };
  tagChips(rule.tagIds, "з тегом ", "include");
  tagChips(rule.excludeTagIds, "без ", "exclude");
  return chips;
}

/** Той самий зміст одним рядком: «IVE · Gaeul · Усі альбоми · крім Wave · з тегом POB · без JP». */
export function describeRule(rule: TemplateRule, catalog: RuleCatalog): string {
  return describeRuleChips(rule, catalog)
    .map((c) => c.label)
    .join(" · ");
}

// ----- Незбережені зміни -----

const sameSet = (a: readonly string[], b: readonly string[]): boolean => {
  const x = new Set(a);
  const y = new Set(b);
  return x.size === y.size && [...x].every((v) => y.has(v));
};

/** Масиви порівнюються як множини, назва й опис — після `trim`. */
export function isRuleStateDirty(a: RuleFormState, b: RuleFormState): boolean {
  if (a.title.trim() !== b.title.trim() || a.description.trim() !== b.description.trim()) return true;
  const x = a.rule;
  const y = b.rule;
  return (
    x.groupId !== y.groupId ||
    x.albumMode !== y.albumMode ||
    x.albumNone !== y.albumNone ||
    x.excludeAlbumNone !== y.excludeAlbumNone ||
    !sameSet(x.memberIds, y.memberIds) ||
    !sameSet(x.albumIds, y.albumIds) ||
    !sameSet(x.excludeAlbumIds, y.excludeAlbumIds) ||
    !sameSet(x.tagIds, y.tagIds) ||
    !sameSet(x.excludeTagIds, y.excludeTagIds)
  );
}

/** Payload для server action `saveDynamicTemplate`. */
export function toDynamicPayload(state: RuleFormState): { title: string; description: string; rule: TemplateRule } {
  return { title: state.title, description: state.description, rule: state.rule };
}

/** Стабільний ключ правила (для debounce й скасування застарілих відповідей). */
export function ruleKey(rule: TemplateRule): string {
  return JSON.stringify(ruleToRpcArgs(rule));
}

/**
 * Каталог вважається недоступним, якщо правило на щось посилається, а відповідний список порожній
 * (читання каталогу при збої повертає []; це не «усе видалено»). Тоді попередження й форму не будуємо.
 */
export function catalogUnavailable(rule: TemplateRule, catalog: RuleCatalog): boolean {
  const albumRefs = rule.albumIds.length + rule.excludeAlbumIds.length > 0;
  const tagRefs = rule.tagIds.length + rule.excludeTagIds.length > 0;
  return (
    (rule.groupId !== "" && catalog.groups.length === 0) ||
    (rule.memberIds.length > 0 && catalog.members.length === 0) ||
    (albumRefs && catalog.albums.length === 0) ||
    (tagRefs && catalog.tags.length === 0)
  );
}

export const CATALOG_UNAVAILABLE_MESSAGE = "Не вдалося завантажити каталог. Оновіть сторінку.";
