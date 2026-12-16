"use client";

import { ConfirmForm } from "@/components/ui/confirm-form";
import { useActionState, useState } from "react";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Button } from "@/components/ui/button";
import type { Album, Group, Member, Tag } from "@/lib/types/catalog";
import type { CardDetail } from "@/lib/types/card";
import { deleteCard, type CardFormState } from "../actions";
import { CardForm } from "../card-form";
import { CARD_DETAIL_LAYOUT } from "./card-detail-layout";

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
    <div className={CARD_DETAIL_LAYOUT}>
      {image}
      <div className="space-y-6">
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => setEditing(true)}>
          Редагувати картку
        </Button>
        <ConfirmForm
          action={deleteAction}
          confirm={{
            title: "Видалити картку?",
            message: `Видалити картку «${card.caption}» з каталогу? Вона зникне і з вашої колекції. Фото теж буде видалено.`,
            confirmLabel: "Видалити картку",
            danger: true,
          }}
        >
          <input type="hidden" name="id" value={card.id} />
          <Button type="submit" variant="danger" disabled={deletePending}>
            {deletePending ? "Видалення…" : "Видалити картку"}
          </Button>
        </ConfirmForm>
      </div>
      {othersCount > 0 && (
        <p className="text-xs text-muted">
          Зміни картки побачать усі, хто має її в колекції.
        </p>
      )}
      {deleteState.status === "error" && deleteState.message && (
        <InlineAlert tone="danger">{deleteState.message}</InlineAlert>
      )}
      </div>
    </div>
  );
}
