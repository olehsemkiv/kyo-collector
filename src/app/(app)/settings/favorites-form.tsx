"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { SelectMenu, type SelectOption, type SelectSection } from "@/components/ui/select-menu";
import { updateFavorites, type FavoritesFormState } from "./actions";

const initialState: FavoritesFormState = { status: "idle" };
const LABEL = "mb-1.5 block text-[13px] font-medium text-muted";

type Props = {
  memberOptions: SelectOption[];
  memberSections: SelectSection[];
  albumOptions: SelectOption[];
  albumSections: SelectSection[];
  memberId: string | null;
  albumId: string | null;
};

export function FavoritesForm({
  memberOptions,
  memberSections,
  albumOptions,
  albumSections,
  memberId,
  albumId,
}: Props) {
  const [state, formAction, pending] = useActionState(updateFavorites, initialState);
  const [member, setMember] = useState<string[]>(memberId ? [memberId] : []);
  const [album, setAlbum] = useState<string[]>(albumId ? [albumId] : []);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label id="fav-member-label" htmlFor="fav-member" className={LABEL}>
          Улюблена учасниця
        </label>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <SelectMenu
              id="fav-member"
              name="favoriteMemberId"
              labelId="fav-member-label"
              label="Улюблена учасниця"
              multiple={false}
              searchable
              options={memberOptions}
              sections={memberSections}
              value={member}
              placeholder="Не вибрано"
              searchPlaceholder="Пошук учасниці…"
              onCommit={setMember}
            />
          </div>
          <Button
            variant="ghost"
            size="md"
            disabled={member.length === 0}
            onClick={() => setMember([])}
            aria-label="Прибрати улюблену учасницю"
          >
            Прибрати
          </Button>
        </div>
      </div>
      <div>
        <label id="fav-album-label" htmlFor="fav-album" className={LABEL}>
          Улюблений альбом
        </label>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <SelectMenu
              id="fav-album"
              name="favoriteAlbumId"
              labelId="fav-album-label"
              label="Улюблений альбом"
              multiple={false}
              searchable
              options={albumOptions}
              sections={albumSections}
              value={album}
              placeholder="Не вибрано"
              searchPlaceholder="Пошук альбому…"
              onCommit={setAlbum}
            />
          </div>
          <Button
            variant="ghost"
            size="md"
            disabled={album.length === 0}
            onClick={() => setAlbum([])}
            aria-label="Прибрати улюблений альбом"
          >
            Прибрати
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Збереження…" : "Зберегти"}
        </Button>
        {state.status === "success" && <InlineAlert tone="success">{state.message}</InlineAlert>}
        {state.status === "error" && state.message && (
          <InlineAlert tone="danger">{state.message}</InlineAlert>
        )}
      </div>
    </form>
  );
}
