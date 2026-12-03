"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { ChoiceChip } from "@/components/ui/choice-chip";
import { Button } from "@/components/ui/button";
import { inputClasses, selectClasses } from "@/components/ui/form-controls";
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

type Named = { id: string; name: string };
type AlbumOpt = { id: string; title: string; year: number | null };
type TagOpt = Named & { is_system: boolean };

const INPUT = inputClasses;
const SELECT = selectClasses;
const LABEL = "mb-1.5 block text-[13px] font-medium text-muted";
const CHECK = "size-4 shrink-0 rounded accent-accent focus-visible:focus-ring";

type Props = {
  /** У режимі каталогу немає «дублікатів» і сортування за кількістю. */
  mode?: ParseMode;
  basePath: string;
  filters: CollectionFilters;
  groups: Named[];
  members: Named[];
  albums: AlbumOpt[];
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
    (filters.groupId ? 1 : 0) +
    (filters.memberId ? 1 : 0) +
    (filters.albumId ? 1 : 0) +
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
    <aside className="space-y-3">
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
  groups,
  members,
  albums,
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

  function onChange(e: FormEvent<HTMLFormElement>) {
    const target = e.target as HTMLInputElement | HTMLSelectElement;
    const form = formRef.current;
    if (!form || target.name === "q") return;
    if (target.name === "group") {
      for (const name of ["member", "album"]) {
        const el = form.elements.namedItem(name);
        if (el instanceof HTMLSelectElement) el.value = "";
      }
    }
    autoRef.current = true;
    form.requestSubmit();
  }

  const sortedTags = [...tags].sort((a, b) => Number(b.is_system) - Number(a.is_system));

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
          <input
            id="f-q"
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            maxLength={MAX_Q_LENGTH}
            placeholder="Пошук за підписом"
            className={INPUT}
          />
        </div>

        <div>
          <label htmlFor="f-group" className={LABEL}>
            Гурт / виконавець
          </label>
          <select id="f-group" name="group" defaultValue={filters.groupId ?? ""} className={SELECT}>
            <option value="">Усі гурти й виконавці</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-member" className={LABEL}>
            Учасниця
          </label>
          <select
            id="f-member"
            name="member"
            defaultValue={filters.memberId ?? ""}
            disabled={!filters.groupId}
            title={filters.groupId ? undefined : "Спершу оберіть групу"}
            className={SELECT}
          >
            <option value="">{filters.groupId ? "Усі учасниці" : "Спершу оберіть групу"}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="f-album" className={LABEL}>
            Альбом
          </label>
          <select
            id="f-album"
            name="album"
            defaultValue={filters.albumId ?? ""}
            disabled={!filters.groupId}
            title={filters.groupId ? undefined : "Спершу оберіть групу"}
            className={SELECT}
          >
            <option value="">{filters.groupId ? "Усі альбоми" : "Спершу оберіть групу"}</option>
            {albums.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
                {a.year ? ` (${a.year})` : ""}
              </option>
            ))}
          </select>
        </div>

        {sortedTags.length > 0 && (
          <fieldset>
            <legend className={LABEL}>Теги (будь-який із вибраних)</legend>
            <div className="flex flex-wrap gap-1.5">
              {sortedTags.map((t) => (
                <ChoiceChip
                  key={t.id}
                  label={t.name}
                  id={`f-tag-${t.id}`}
                  name="tag"
                  value={t.id}
                  defaultChecked={filters.tagIds.includes(t.id)}
                />
              ))}
            </div>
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
          <label htmlFor="f-sort" className={LABEL}>
            Сортування
          </label>
          <select id="f-sort" name="sort" defaultValue={filters.sort} className={SELECT}>
            {(mode === "catalog" ? SORT_OPTIONS_CATALOG : SORT_OPTIONS).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isPending}>
            {isPending ? "Застосування…" : "Застосувати"}
          </Button>
          {(hasActiveFilters(filters) || filters.sort !== "new") && (
            <Link
              href={buildCollectionHref(basePath, resetFilters(filters))}
              className="rounded-control text-sm text-muted underline underline-offset-4 interactive hover:text-fg focus-visible:focus-ring"
            >
              Скинути фільтри
            </Link>
          )}
        </div>
      </form>
  );
}
