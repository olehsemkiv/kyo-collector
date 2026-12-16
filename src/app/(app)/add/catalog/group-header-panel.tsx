"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChartPie, MoreHorizontal, Pencil, Trash2, UserRound, UsersRound } from "lucide-react";
import { CatalogImage } from "@/components/catalog-image";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { groupKindLabel } from "@/lib/catalog/display";
import type { GroupKind } from "@/lib/types/catalog";
import { deleteGroup } from "./actions";
import { ItemEditDialog, type DialogPhoto } from "./item-edit-dialog";
import { useCatalogAction } from "./use-catalog-action";

const LINK_PLAIN =
  "inline-flex items-center gap-1 rounded-control text-sm text-accent-ink underline decoration-transparent underline-offset-4 interactive hover:decoration-current focus-visible:focus-ring";

/**
 * Шапка вибраного гурту: фото (власне, інакше найновіший альбом; у соло — фото виконавця), назва, бейдж типу,
 * «Статистика» й меню «⋯» (лише для автора): редагувати (модалка: назва, фото, Гурт/Соло) або видалити.
 */
export function GroupHeaderPanel({
  group,
  imagePath,
  photo,
  canEdit,
  userId,
  openEditor = false,
}: {
  group: { id: string; name: string; kind: GroupKind };
  /** Фото, яке показуємо зараз (з урахуванням fallback). */
  imagePath: string | null;
  /** Що можна замінити в модалці: фото гурту, або (соло) фото єдиної учасниці. */
  photo: DialogPhoto | null;
  canEdit: boolean;
  userId: string;
  /** Щойно створений гурт: одразу відкрити модалку (додати фото). */
  openEditor?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(openEditor && canEdit);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteState, deleteAction, deletePending] = useCatalogAction(deleteGroup);
  const [, startTransition] = useTransition();
  const Icon = group.kind === "solo" ? UserRound : UsersRound;

  const items: ActionMenuItem[] = [
    { key: "edit", label: "Редагувати гурт", icon: Pencil, onSelect: () => setEditing(true) },
    {
      key: "delete",
      label: "Видалити гурт",
      icon: Trash2,
      iconClassName: "text-danger-ink",
      onSelect: () => setConfirmDelete(true),
    },
  ];

  function confirmedDelete() {
    setConfirmDelete(false);
    const fd = new FormData();
    fd.set("id", group.id);
    startTransition(() => deleteAction(fd));
  }

  const deleteError = !deletePending && deleteState.status === "error" ? deleteState.message : undefined;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        {imagePath ? (
          <CatalogImage path={imagePath} alt={group.name} sizes="64px" className="size-16 rounded-tile!" />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center rounded-tile bg-surface-2 text-subtle"
          >
            <Icon size={28} strokeWidth={1.5} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold text-fg" title={group.name}>
            {group.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <Badge tone={group.kind === "solo" ? "accent" : "neutral"}>{groupKindLabel(group.kind)}</Badge>
            <Link href={`/groups/${group.id}`} className={LINK_PLAIN}>
              <ChartPie size={16} strokeWidth={1.75} aria-hidden="true" />
              Статистика
            </Link>
          </div>
        </div>
        {canEdit && (
          <ActionMenu
            id={`group-menu-${group.id}`}
            label={`Дії з гуртом «${group.name}»`}
            menuLabel={`Дії з гуртом «${group.name}»`}
            items={items}
            align="end"
            disabled={deletePending}
            triggerClassName="flex size-10 shrink-0 items-center justify-center rounded-control text-muted interactive hover:bg-surface-2 hover:text-fg focus-visible:focus-ring aria-disabled:opacity-60"
          >
            <MoreHorizontal size={20} strokeWidth={1.75} aria-hidden="true" />
          </ActionMenu>
        )}
      </div>
      {deleteError && (
        <p role="alert" className="text-sm text-danger-ink">
          {deleteError}
        </p>
      )}
      {editing && (
        <ItemEditDialog
          mode="edit"
          kind="group"
          item={{ id: group.id, label: group.name }}
          photo={photo}
          groupKind={group.kind}
          userId={userId}
          confirmText={`Видалити групу «${group.name}»?`}
          onClose={() => {
            setEditing(false);
            // Прибрати ?new=1, щоб оновлення сторінки не відкривало модалку знову.
            if (openEditor) router.replace(`/add/catalog?group=${group.id}`, { scroll: false });
          }}
        />
      )}
      <ConfirmDialog
        open={confirmDelete}
        title="Видалити?"
        message={`Видалити групу «${group.name}»?`}
        confirmLabel="Видалити"
        danger
        busy={deletePending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={confirmedDelete}
      />
    </div>
  );
}
