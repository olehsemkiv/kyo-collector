"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Search } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { TagPicker } from "@/components/ui/tag-picker";
import { Button } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form-controls";
import { SelectMenu, type SelectOption, type SelectSection } from "@/components/ui/select-menu";
import { splitTags } from "@/lib/catalog/tag-split";
import type { FilterOptions } from "@/lib/collection/filter-options";
import {
  MAX_Q_LENGTH,
  SORT_OPTIONS,
  SORT_OPTIONS_CATALOG,
  buildCollectionHref,
  filtersFromFormData,
  hasActiveFilters,
  resetFilters,
  type CollectionFilters,
  type ParseMode,
} from "@/lib/collection/params";

type TagOpt = { id: string; name: string; is_system: boolean };

const INPUT = inputClasses;
const LABEL = "mb-1.5 block text-[13px] font-medium text-muted";
const CHECK = "size-4 shrink-0 rounded accent-accent focus-visible:focus-ring";

type Props = {
  /** У режимі каталогу немає «дублікатів» і сортування за кількістю. */
  mode?: ParseMode;
  basePath: string;
  filters: CollectionFilters;
  options: FilterOptions;
  tags: TagOpt[];
};

// Id контрола, який треба повернути у фокус після перемонтування форми (key змінюється з URL).
let pendingFocusId: string | null = null;

/** Зовнішня обгортка не перемонтовується: тут живуть `open` і стан переходу. Форма всередині має key. */
export function CollectionFilters({ formKey, ...props }: Props & { formKey: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const { filters, basePath } = props;

  useEffect(() => {
    const el = document.getElementById("collection-results");
    if (!el) return;
    if (isPending) el.setAttribute("aria-busy", "true");
    else el.removeAttribute("aria-busy");
  }, [isPending]);

  const activeCount =
    filters.groupIds.length +
    filters.memberIds.length +
    filters.albumIds.length +
    filters.noAlbumGroupIds.length +
    filters.tagIds.length +
    (filters.q ? 1 : 0) +
    (filters.dup ? 1 : 0);

  function navigate(f: CollectionFilters, mode: "push" | "replace", focusId: string | null) {
    pendingFocusId = focusId;
    startTransition(() => {
      const href = buildCollectionHref(basePath, f);
      if (mode === "replace") router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    });
  }

  return (
    <aside className="space-y-3 md:sticky md:top-[1.875rem] md:-m-1.5 md:max-h-[calc(100dvh-3rem)] md:self-start md:overflow-y-auto md:overscroll-contain md:p-1.5">
      <Button
        variant="secondary"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="collection-filters-panel"
        className="w-full md:hidden"
      >
        Фільтри{activeCount > 0 ? ` · ${activeCount}` : ""}
      </Button>
      <FilterForm key={formKey} {...props} open={open} isPending={isPending} navigate={navigate} />
    </aside>
  );
}

function FilterForm({
  mode = "collection",
  basePath,
  filters,
  options,
  tags,
  open,
  isPending,
  navigate,
}: Props & {
  open: boolean;
  isPending: boolean;
  navigate: (f: CollectionFilters, mode: "push" | "replace", focusId: string | null) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const autoRef = useRef(false);

  useEffect(() => {
    if (pendingFocusId) {
      document.getElementById(pendingFocusId)?.focus();
      pendingFocusId = null;
    }
  }, []);

  // Нативне очищення поля пошуку («×») не викликає submit.
  useEffect(() => {
    const input = formRef.current?.elements.namedItem("q");
    if (!(input instanceof HTMLInputElement)) return;
    const onSearch = () => {
      if (input.value === "" && filters.q) {
        autoRef.current = true;
        formRef.current?.requestSubmit();
      }
    };
    input.addEventListener("search", onSearch);
    return () => input.removeEventListener("search", onSearch);
  }, [filters.q]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const auto = autoRef.current;
    autoRef.current = false;
    const f = filtersFromFormData(new FormData(e.currentTarget), { mode });
    const active = document.activeElement;
    const focusId = active instanceof HTMLElement && formRef.current?.contains(active) ? active.id || null : null;
    navigate(f, auto ? "replace" : "push", focusId);
  }

  // Теги й «дублікати» застосовуються одразу. Мультиселекти/сортування — через commitField (hidden inputs не дають change).
  function onChange(e: FormEvent<HTMLFormElement>) {
    const target = e.target as HTMLInputElement;
    const form = formRef.current;
    if (!form || (target.name !== "tag" && target.name !== "dup")) return;
    autoRef.current = true;
    form.requestSubmit();
  }

  /** Замінює значення поля й застосовує фільтри (replace). Зняті гурти забирають із собою учасниць і альбоми. */
  function commitField(field: "group" | "member" | "album" | "sort" | "tag", values: string[], focusId: string) {
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    // Теги — дві частини одного поля: відмічені основні чипи лишаються, замінюється лише «решта».
    const primaryIds = new Set(splitTags(tags).primary.map((t) => t.id));
    const keptPrimary =
      field === "tag" ? fd.getAll("tag").filter((v): v is string => typeof v === "string" && primaryIds.has(v)) : [];
    fd.delete(field);
    for (const v of keptPrimary) fd.append(field, v);
    for (const v of values) fd.append(field, v);
    if (field === "group") {
      const keep = new Set(values);
      for (const [name, owner] of [
        ["member", memberGroup],
        ["album", albumGroup],
      ] as const) {
        const current = fd.getAll(name);
        fd.delete(name);
        for (const v of current) if (typeof v === "string" && keep.has(owner.get(v) ?? "")) fd.append(name, v);
      }
    }
    navigate(filtersFromFormData(fd, { mode }), "replace", focusId);
  }

  const memberGroup = new Map(options.members.map((m) => [m.value, m.groupId]));
  const albumGroup = new Map(options.albums.map((a) => [a.value, a.groupId]));

  const chosenGroups = options.groups.filter((g) => filters.groupIds.includes(g.value));
  const sections: SelectSection[] | undefined =
    chosenGroups.length >= 2 ? chosenGroups.map((g) => ({ id: g.value, label: g.label })) : undefined;
  const chosen = new Set(filters.groupIds);
  const groupSelectOptions: SelectOption[] = options.groups.map((g) => ({
    value: g.value,
    label: g.label,
    thumb: { path: g.imagePath, shape: "square" },
  }));
  const memberSelectOptions: SelectOption[] = options.members
    .filter((m) => chosen.has(m.groupId))
    .map((m) => ({
      value: m.value,
      label: m.label,
      section: m.groupId,
      thumb: { path: m.imagePath, shape: "round" },
    }));
  const albumSelectOptions: SelectOption[] = options.albums
    .filter((a) => chosen.has(a.groupId))
    .map((a) => ({
      value: a.value,
      label: a.label,
      description: a.description || undefined,
      section: a.groupId,
      thumb: { path: a.imagePath, shape: "square" },
      ...(a.kind === "none" ? { icon: "other" as const } : {}),
    }));
  const albumValue = [...filters.albumIds, ...filters.noAlbumGroupIds.map((g) => `none:${g}`)];
  const noGroup = filters.groupIds.length === 0;
  const onlySolo = chosenGroups.length > 0 && chosenGroups.every((g) => g.kind === "solo");
  const memberDisabledText = noGroup
    ? "Спершу оберіть групу"
    : onlySolo
      ? "У соло-виконавців немає учасниць"
      : "Немає учасниць";
  const sortSelectOptions: SelectOption[] = (mode === "catalog" ? SORT_OPTIONS_CATALOG : SORT_OPTIONS).map(
    (o) => ({ value: o.value, label: o.label }),
  );

  return (
      <form
        ref={formRef}
        role="search"
        aria-label={mode === "catalog" ? "Фільтри каталогу" : "Фільтри колекції"}
        id="collection-filters-panel"
        method="get"
        action={basePath}
        onSubmit={onSubmit}
        onChange={onChange}
        className={`${open ? "block" : "hidden md:block"} space-y-4 rounded-panel border border-line bg-surface p-4`}
      >
        {/* таб статусу не скидається submit-ом фільтрів */}
        <input type="hidden" name="status" value={filters.status} />
        <div>
          <label htmlFor="f-q" className={LABEL}>
            Пошук
          </label>
          <div className="relative">
            <input
              id="f-q"
              type="search"
              name="q"
              defaultValue={filters.q ?? ""}
              maxLength={MAX_Q_LENGTH}
              placeholder="Пошук за підписом"
              className={cn(INPUT, "pr-10 [&::-webkit-search-cancel-button]:mr-5")}
            />
            <button
              type="submit"
              aria-label="Шукати"
              className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-control text-muted interactive hover:text-fg focus-visible:focus-ring"
            >
              <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div>
          <label id="f-group-label" htmlFor="f-group" className={LABEL}>
            Гурт / виконавець
          </label>
          <SelectMenu
            id="f-group"
            name="group"
            labelId="f-group-label"
            label="Гурт / виконавець"
            multiple
            options={groupSelectOptions}
            value={filters.groupIds}
            placeholder="Усі гурти й виконавці"
            searchPlaceholder="Пошук гурту…"
            busy={isPending}
            onCommit={(v) => commitField("group", v, "f-group")}
          />
        </div>

        <div>
          <label id="f-member-label" htmlFor="f-member" className={LABEL}>
            Учасниця
          </label>
          <SelectMenu
            id="f-member"
            name="member"
            labelId="f-member-label"
            label="Учасниця"
            multiple
            options={memberSelectOptions}
            sections={sections}
            value={filters.memberIds}
            placeholder="Усі учасниці"
            searchPlaceholder="Пошук учасниці…"
            disabled={memberSelectOptions.length === 0}
            disabledText={memberDisabledText}
            busy={isPending}
            onCommit={(v) => commitField("member", v, "f-member")}
          />
        </div>

        <div>
          <label id="f-album-label" htmlFor="f-album" className={LABEL}>
            Альбом
          </label>
          <SelectMenu
            id="f-album"
            name="album"
            labelId="f-album-label"
            label="Альбом"
            multiple
            options={albumSelectOptions}
            sections={sections}
            value={albumValue}
            placeholder="Усі альбоми"
            searchPlaceholder="Пошук альбому…"
            disabled={albumSelectOptions.length === 0}
            disabledText={noGroup ? "Спершу оберіть групу" : "Немає альбомів"}
            busy={isPending}
            onCommit={(v) => commitField("album", v, "f-album")}
          />
        </div>

        {tags.length > 0 && (
          <fieldset>
            <legend className={LABEL}>Теги (будь-який із вибраних)</legend>
            <TagPicker
              idPrefix="f-tag"
              name="tag"
              tags={tags}
              selected={filters.tagIds}
              primaryMode="filter"
              busy={isPending}
              onCommitRest={(v) => commitField("tag", v, "f-tag-more")}
            />
          </fieldset>
        )}

        {mode === "collection" && (
          <label className="flex items-center gap-2 text-sm text-fg">
            <input
              id="f-dup"
              type="checkbox"
              name="dup"
              value="1"
              defaultChecked={filters.dup}
              className={CHECK}
            />
            Лише з дублікатами (×2+)
          </label>
        )}

        <div>
          <label id="f-sort-label" htmlFor="f-sort" className={LABEL}>
            Сортування
          </label>
          <SelectMenu
            id="f-sort"
            name="sort"
            labelId="f-sort-label"
            label="Сортування"
            multiple={false}
            options={sortSelectOptions}
            value={[filters.sort]}
            placeholder=""
            busy={isPending}
            onCommit={(v) => commitField("sort", v, "f-sort")}
          />
        </div>

        {(hasActiveFilters(filters) || filters.sort !== "new") && (
          <Link
            href={buildCollectionHref(basePath, resetFilters(filters))}
            className="inline-block rounded-control text-sm text-muted underline underline-offset-4 interactive hover:text-fg focus-visible:focus-ring"
          >
            Скинути фільтри
          </Link>
        )}
      </form>
  );
}
