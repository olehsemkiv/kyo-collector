"use client";

import { useId } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SelectMenu, type SelectOption } from "@/components/ui/select-menu";
import { TagPicker } from "@/components/ui/tag-picker";
import { hintClasses, labelClasses } from "@/components/ui/form-controls";
import { albumYearLabel, compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { NO_ALBUM_LABEL, sortMembers } from "@/lib/catalog/display";
import { groupImagePath } from "@/lib/groups/group-image";
import {
  albumSelection,
  NO_ALBUM_VALUE,
  setAlbumMode,
  setAlbumSelection,
  setExcludeTags,
  setIncludeTags,
  setRuleGroup,
  TEMPLATE_RULE_LIMITS,
  type AlbumMode,
  type TemplateRule,
} from "@/lib/templates/rule";
import type { Album, Group, Member, Tag } from "@/lib/types/catalog";

const MODE_OPTIONS = [
  { value: "all", label: "Усі альбоми" },
  { value: "only", label: "Лише вибрані" },
] as const;

const TAG_LIMIT_NOTE = `Досягнуто ліміт: ${TEMPLATE_RULE_LIMITS.tags} тегів у списку`;

/** Керовані поля правила: гурт, учасниці, альбоми, теги. Стан живе в батькові (`rule` + `onChange`). */
export function RuleFields({
  rule,
  onChange,
  groups,
  members,
  albums,
  tags,
  groupInvalid,
}: {
  rule: TemplateRule;
  onChange: (rule: TemplateRule) => void;
  groups: Group[];
  members: Member[];
  albums: Album[];
  tags: Tag[];
  groupInvalid: boolean;
}) {
  const uid = useId();
  const group = groups.find((g) => g.id === rule.groupId);
  const isSolo = group?.kind === "solo";
  const groupMembers = sortMembers(members.filter((m) => m.group_id === rule.groupId));
  const groupAlbums = albums.filter((a) => a.group_id === rule.groupId).sort(compareAlbumsByRelease);

  const groupOptions: SelectOption[] = groups.map((g) => ({
    value: g.id,
    label: g.name,
    description: g.kind === "solo" ? "соло" : undefined,
    thumb: { path: groupImagePath(g, members, albums), shape: "square" },
  }));
  const memberOptions: SelectOption[] = groupMembers.map((m) => ({
    value: m.id,
    label: m.name,
    thumb: { path: m.photo_path, shape: "round" },
  }));
  const albumOptions: SelectOption[] = [
    { value: NO_ALBUM_VALUE, label: NO_ALBUM_LABEL, description: "без альбому", icon: "other" },
    ...groupAlbums.map((a) => ({
      value: a.id,
      label: a.title,
      description: albumYearLabel(a) || undefined,
      thumb: { path: a.cover_path, shape: "square" as const },
    })),
  ];
  const only = rule.albumMode === "only";
  const albumsMissing = only && rule.albumIds.length === 0 && !rule.albumNone;

  return (
    <div className="space-y-5">
      <div>
        <label id={`${uid}-group-label`} htmlFor={`${uid}-group`} className={labelClasses}>
          Гурт / виконавець
        </label>
        <SelectMenu
          id={`${uid}-group`}
          name="ruleGroup"
          labelId={`${uid}-group-label`}
          label="Гурт / виконавець"
          multiple={false}
          searchable
          options={groupOptions}
          value={rule.groupId ? [rule.groupId] : []}
          placeholder="Оберіть гурт або виконавця"
          searchPlaceholder="Пошук гурту…"
          invalid={groupInvalid}
          describedBy={groupInvalid ? `${uid}-group-error` : undefined}
          onCommit={([v]) => onChange(setRuleGroup(rule, v ?? ""))}
        />
        {groupInvalid && (
          <p id={`${uid}-group-error`} role="alert" className="mt-1 text-sm text-danger-ink">
            Оберіть гурт
          </p>
        )}
      </div>

      {rule.groupId && !isSolo && (
        <div>
          <label id={`${uid}-members-label`} htmlFor={`${uid}-members`} className={labelClasses}>
            Учасниці
          </label>
          <SelectMenu
            id={`${uid}-members`}
            name="ruleMembers"
            labelId={`${uid}-members-label`}
            label="Учасниці"
            multiple
            options={memberOptions}
            value={rule.memberIds}
            placeholder="Усі учасниці"
            searchPlaceholder="Пошук учасниці…"
            maxSelected={TEMPLATE_RULE_LIMITS.members}
            onCommit={(values) => onChange({ ...rule, memberIds: values })}
          />
          <p className={hintClasses}>Юніт-картки з вибраною учасницею теж входять</p>
        </div>
      )}

      {rule.groupId && (
        <div className="space-y-3">
          <SegmentedControl<AlbumMode>
            legend="Альбоми"
            name={`${uid}-album-mode`}
            options={MODE_OPTIONS}
            value={rule.albumMode}
            onChange={(mode) => onChange(setAlbumMode(rule, mode))}
          />
          <div>
            <label id={`${uid}-albums-label`} htmlFor={`${uid}-albums`} className={labelClasses}>
              {only ? "Альбоми" : "Крім альбомів"}
            </label>
            <SelectMenu
              id={`${uid}-albums`}
              name="ruleAlbums"
              labelId={`${uid}-albums-label`}
              label={only ? "Альбоми" : "Крім альбомів"}
              multiple
              searchable
              options={albumOptions}
              value={albumSelection(rule)}
              placeholder={only ? "Оберіть альбоми" : "Нічого не виключати"}
              searchPlaceholder="Пошук альбому…"
              maxSelected={TEMPLATE_RULE_LIMITS.albums + 1}
              invalid={albumsMissing}
              describedBy={albumsMissing ? `${uid}-albums-error` : undefined}
              onCommit={(values) => onChange(setAlbumSelection(rule, values))}
            />
            {albumsMissing ? (
              <p id={`${uid}-albums-error`} role="alert" className="mt-1 text-sm text-danger-ink">
                Оберіть хоча б один альбом або «{NO_ALBUM_LABEL}»
              </p>
            ) : (
              !only && <p className={hintClasses}>Наприклад, японські релізи</p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <fieldset className="min-w-0">
          <legend className={labelClasses}>Будь-який із тегів</legend>
          <TagPicker
            idPrefix={`${uid}-tag-in`}
            name="ruleTagsInclude"
            primaryMode="filter"
            tags={tags.filter((t) => !rule.excludeTagIds.includes(t.id))}
            selected={rule.tagIds}
            onChange={(ids) => onChange(setIncludeTags(rule, ids))}
            max={TEMPLATE_RULE_LIMITS.tags}
            limitNote={TAG_LIMIT_NOTE}
          />
          <p className={hintClasses}>Порожньо — без обмеження за тегами</p>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={labelClasses}>Без тегів</legend>
          <TagPicker
            idPrefix={`${uid}-tag-ex`}
            name="ruleTagsExclude"
            primaryMode="filter"
            tags={tags.filter((t) => !rule.tagIds.includes(t.id))}
            selected={rule.excludeTagIds}
            onChange={(ids) => onChange(setExcludeTags(rule, ids))}
            max={TEMPLATE_RULE_LIMITS.tags}
            limitNote={TAG_LIMIT_NOTE}
          />
          <p className={hintClasses}>Картки з цими тегами не потраплять у темплейт (наприклад, JP)</p>
        </fieldset>
      </div>
    </div>
  );
}
