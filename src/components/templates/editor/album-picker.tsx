"use client";

import { useMemo, useState } from "react";
import {
  compareAlbumsOldestFirst,
  type AlbumRef,
  type PickedCard,
} from "@/lib/templates/editor-state";
import { fetchAlbumCards, fetchGroupAlbumCards, toPicked } from "@/lib/templates/editor-queries";
import type { Album, Group } from "@/lib/types/catalog";

const SELECT =
  "min-h-9 min-w-0 rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";
const BTN =
  "min-h-9 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50";

const albumLabel = (a: Album) => (a.year ? `${a.title} (${a.year})` : a.title);

/** «Заповнити з альбому»: гурт -> альбом -> картки альбому. */
export function AlbumFillPicker({
  groups,
  albums,
  disabled,
  onFill,
}: {
  groups: Group[];
  albums: Album[];
  disabled: boolean;
  onFill: (album: { id: string; title: string }, cards: PickedCard[]) => void;
}) {
  const [groupId, setGroupId] = useState("");
  const [albumId, setAlbumId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groupAlbums = useMemo(
    () =>
      albums
        .filter((a) => a.group_id === groupId)
        .sort(compareAlbumsOldestFirst),
    [albums, groupId],
  );

  async function fill() {
    const album = groupAlbums.find((a) => a.id === albumId);
    if (!album) return;
    setBusy(true);
    setError(null);
    const rows = await fetchAlbumCards(album.id);
    setBusy(false);
    if (!rows) {
      setError("Не вдалося завантажити картки альбому");
      return;
    }
    if (rows.length === 0) {
      setError("В альбомі ще немає карток");
      return;
    }
    onFill({ id: album.id, title: album.title }, rows.map(toPicked));
    setAlbumId("");
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Гурт"
          value={groupId}
          onChange={(e) => {
            setGroupId(e.target.value);
            setAlbumId("");
          }}
          className={SELECT}
        >
          <option value="">Гурт…</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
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
          <option value="">Альбом…</option>
          {groupAlbums.map((a) => (
            <option key={a.id} value={a.id}>
              {albumLabel(a)}
            </option>
          ))}
        </select>
        <button type="button" onClick={fill} disabled={disabled || !albumId || busy} className={BTN}>
          {busy ? "Завантаження…" : "Заповнити"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

/** «Розділ на кожен альбом гурту». */
export function GroupAlbumsPicker({
  groups,
  albums,
  disabled,
  onCreate,
}: {
  groups: Group[];
  albums: Album[];
  disabled: boolean;
  onCreate: (albums: AlbumRef[], cardsByAlbum: Map<string, PickedCard[]>) => void;
}) {
  const [groupId, setGroupId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!groupId) return;
    setBusy(true);
    setError(null);
    const rows = await fetchGroupAlbumCards(groupId);
    setBusy(false);
    if (!rows) {
      setError("Не вдалося завантажити картки гурту");
      return;
    }
    const by = new Map<string, PickedCard[]>();
    for (const r of rows) {
      if (!r.album_id) continue;
      const list = by.get(r.album_id);
      if (list) list.push(toPicked(r));
      else by.set(r.album_id, [toPicked(r)]);
    }
    if (by.size === 0) {
      setError("У цього гурту немає карток з альбомами");
      return;
    }
    onCreate(
      albums.filter((a) => a.group_id === groupId),
      by,
    );
    setGroupId("");
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Гурт для розділів за альбомами"
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
          className={SELECT}
        >
          <option value="">Гурт…</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <button type="button" onClick={create} disabled={disabled || !groupId || busy} className={BTN}>
          {busy ? "Завантаження…" : "Розділ на кожен альбом гурту"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
