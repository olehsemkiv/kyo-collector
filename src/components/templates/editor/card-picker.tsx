"use client";

import { useEffect, useMemo, useState } from "react";
import { CardImage } from "@/components/card-image";
import type { PickedCard } from "@/lib/templates/editor-state";
import {
  searchCatalogCards,
  SEARCH_LIMIT,
  toPicked,
  type CatalogRow,
} from "@/lib/templates/editor-queries";
import type { Album, Group, Member } from "@/lib/types/catalog";

const DEBOUNCE_MS = 400;
const SELECT =
  "min-h-9 min-w-0 rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";

type Loaded = { key: string; rows: CatalogRow[] | null };

/** Ручний пошук карток каталогу. Клік додає картку в розділ або прибирає її. */
export function CardPicker({
  groups,
  members,
  albums,
  selectedIds,
  elsewhere,
  addDisabledReason,
  onToggle,
}: {
  groups: Group[];
  members: Member[];
  albums: Album[];
  /** Картки цього розділу. */
  selectedIds: ReadonlySet<string>;
  /** card_id -> назва іншого розділу, де вона вже стоїть. */
  elsewhere: ReadonlyMap<string, string>;
  /** Якщо задано — додавати нових карток не можна (ліміт). */
  addDisabledReason: string | null;
  onToggle: (card: PickedCard, selected: boolean) => void;
}) {
  const [groupId, setGroupId] = useState("");
  const [memberId, setMemberId] = useState("");
  const [albumId, setAlbumId] = useState("");
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(text), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text]);

  useEffect(() => {
    const key = `${groupId}|${memberId}|${albumId}|${debounced}`;
    let cancelled = false;
    searchCatalogCards({ groupId, memberId, albumId, q: debounced })
      .then((rows) => {
        if (!cancelled) setLoaded({ key, rows });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, rows: null });
      });
    return () => {
      cancelled = true;
    };
  }, [groupId, memberId, albumId, debounced]);

  const groupMembers = useMemo(() => members.filter((m) => m.group_id === groupId), [members, groupId]);
  const groupAlbums = useMemo(() => albums.filter((a) => a.group_id === groupId), [albums, groupId]);
  // Завантаження показуємо одразу при зміні запиту (ще до дебаунсу).
  const loading =
    !loaded || text !== debounced || loaded.key !== `${groupId}|${memberId}|${albumId}|${debounced}`;

  return (
    <div className="space-y-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Пошук за назвою версії"
          aria-label="Пошук за назвою версії"
          className={`${SELECT} w-56`}
        />
        <select
          aria-label="Гурт"
          value={groupId}
          onChange={(e) => {
            setGroupId(e.target.value);
            setMemberId("");
            setAlbumId("");
          }}
          className={SELECT}
        >
          <option value="">Усі гурти</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Учасниця"
          value={memberId}
          onChange={(e) => setMemberId(e.target.value)}
          disabled={!groupId}
          className={SELECT}
        >
          <option value="">Усі учасниці</option>
          {groupMembers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Альбом"
          value={albumId}
          onChange={(e) => setAlbumId(e.target.value)}
          disabled={!groupId}
          className={SELECT}
        >
          <option value="">Усі альбоми</option>
          {groupAlbums.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
      </div>
      {addDisabledReason && <p className="text-xs text-amber-800">{addDisabledReason}</p>}
      <div aria-live="polite" className="min-h-5 text-xs text-zinc-600">
        {loading
          ? "Завантаження…"
          : loaded.rows === null
            ? <span role="alert" className="text-red-700">Не вдалося завантажити картки</span>
            : loaded.rows.length === 0
              ? "Нічого не знайдено"
              : loaded.rows.length >= SEARCH_LIMIT
                ? `Показано перші ${SEARCH_LIMIT}: уточніть пошук`
                : `Знайдено: ${loaded.rows.length}`}
      </div>
      {!loading && loaded.rows && loaded.rows.length > 0 && (
        <ul
          aria-label="Картки каталогу"
          className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3"
        >
          {loaded.rows.map((r) => {
            const selected = selectedIds.has(r.id);
            const other = elsewhere.get(r.id);
            const blocked = !selected && (other !== undefined || addDisabledReason !== null);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  disabled={blocked}
                  aria-pressed={selected}
                  onClick={() => onToggle(toPicked(r), selected)}
                  title={other !== undefined ? `вже в розділі «${other}»` : r.caption}
                  className={`block w-full space-y-1 rounded-md p-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected ? "ring-2 ring-green-600" : "hover:bg-white"
                  }`}
                >
                  <CardImage path={r.image_path} alt="" sizes="96px" />
                  <span className="line-clamp-2 block text-[11px] leading-tight text-zinc-800">
                    {selected && <span aria-hidden="true">✓ </span>}
                    {r.caption}
                  </span>
                  <span className="block truncate text-[11px] text-zinc-500">
                    {r.member_name ?? r.group_name}
                  </span>
                  {other !== undefined && (
                    <span className="block text-[11px] leading-tight text-amber-800">
                      вже в розділі «{other}»
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
