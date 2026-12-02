"use client";

import { useActionState, useState } from "react";
import type { Album, Group, Member, Tag } from "@/lib/types/catalog";
import type { CardDetail } from "@/lib/types/card";
import { deleteCard, type CardFormState } from "../actions";
import { CardForm } from "../card-form";

const initialState: CardFormState = { status: "idle" };

export function CardAuthorPanel({
  card,
  userId,
  groups,
  members,
  albums,
  tags,
  image,
  othersCount,
  children,
}: {
  card: CardDetail;
  userId: string;
  groups: Group[];
  members: Member[];
  albums: Album[];
  tags: Tag[];
  image: React.ReactNode;
  /** Скільки ІНШИХ користувачів мають картку в колекції (зміни побачать вони, видалити не можна). */
  othersCount: number;
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteCard,
    initialState,
  );

  if (editing) {
    return (
      <div className="max-w-2xl">
      <CardForm
        // key: форма перечитує початкові значення після кожного збереження
        key={card.updated_at}
        mode="edit"
        userId={userId}
        groups={groups}
        members={members}
        albums={albums}
        tags={tags}
        initial={card}
        onSuccess={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,22rem)_1fr]">
      {image}
      <div className="space-y-6">
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          Редагувати картку
        </button>
        <form
          action={deleteAction}
          onSubmit={(e) => {
            if (!window.confirm(`Видалити картку «${card.caption}» з каталогу? Вона зникне і з вашої колекції. Фото теж буде видалено.`)) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="id" value={card.id} />
          <button
            type="submit"
            disabled={deletePending}
            className="rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            {deletePending ? "Видалення…" : "Видалити картку"}
          </button>
        </form>
      </div>
      {othersCount > 0 && (
        <p className="text-xs text-zinc-500">
          Зміни картки побачать усі, хто має її в колекції.
        </p>
      )}
      {deleteState.status === "error" && deleteState.message && (
        <p role="alert" className="text-sm text-red-600">
          {deleteState.message}
        </p>
      )}
      </div>
    </div>
  );
}
