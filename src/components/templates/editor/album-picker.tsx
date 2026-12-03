"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputCompactClasses } from "@/components/ui/form-controls";
import {
  compareAlbumsOldestFirst,
  type AlbumRef,
  type PickedCard,
} from "@/lib/templates/editor-state";
import { fetchAlbumCards, fetchGroupAlbumCards, toPicked } from "@/lib/templates/editor-queries";
import type { Album, Group } from "@/lib/types/catalog";

const SELECT = `${inputCompactClasses} min-h-9 min-w-44 max-w-full`;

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
        <Button variant="secondary" onClick={fill} disabled={disabled || !albumId || busy}>
          {busy ? "Завантаження…" : "Заповнити"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger-ink">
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
        <Button variant="secondary" onClick={create} disabled={disabled || !groupId || busy}>
          {busy ? "Завантаження…" : "Розділ на кожен альбом гурту"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
