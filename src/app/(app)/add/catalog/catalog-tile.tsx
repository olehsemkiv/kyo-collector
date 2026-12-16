"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { CatalogImage } from "@/components/catalog-image";
import { cn } from "@/components/ui/cn";
import { ItemEditDialog, type DialogPhoto, type EditItem } from "./item-edit-dialog";

/**
 * Плитка учасниці / альбому каталогу: фото, назва, (рік). Своя — кнопка, що відкриває модалку
 * редагування; чужа — статична (змінювати може лише автор).
 */
export function CatalogTile({
  kind,
  item,
  imagePath,
  caption,
  colorBar,
  canEdit,
  userId,
  confirmText,
}: {
  kind: "member" | "album";
  item: EditItem;
  imagePath: string | null;
  /** Другий рядок під назвою (рік альбому). */
  caption?: string;
  /** Колір шматка діаграми з обкладинки (вже скоригований) — смужка внизу фото. */
  colorBar?: string | null;
  canEdit: boolean;
  userId: string;
  confirmText: string;
}) {
  const [open, setOpen] = useState(false);
  const round = kind === "member";
  const photo: DialogPhoto = { kind, id: item.id, path: imagePath, canUpload: canEdit };

  const body = (
    <>
      <span className={cn("relative block w-full", round ? "px-2" : "")}>
        <CatalogImage
          path={imagePath}
          alt=""
          fallbackLabel={item.label}
          sizes={round ? "96px" : "160px"}
          className={cn("w-full", round ? "rounded-full!" : "rounded-tile!")}
        />
        {colorBar && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-1.5 rounded-b-tile"
            style={{ backgroundColor: colorBar }}
          />
        )}
        {canEdit && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute flex size-6 items-center justify-center rounded-full bg-surface text-muted shadow-pop",
              round ? "bottom-0 right-2" : "right-1.5 top-1.5",
            )}
          >
            <Pencil size={12} strokeWidth={1.75} />
          </span>
        )}
      </span>
      <span className="mt-2 block w-full min-w-0 text-center">
        <span className="block truncate text-sm font-medium text-fg" title={item.label}>
          {item.label}
        </span>
        {caption && <span className="block text-xs text-muted">{caption}</span>}
      </span>
    </>
  );

  const tileClasses = "flex w-full flex-col items-center rounded-tile p-1.5 text-center";
  return (
    <li>
      {canEdit ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Редагувати «${item.label}»`}
          aria-haspopup="dialog"
          className={cn(tileClasses, "interactive hover:bg-surface-2 focus-visible:focus-ring")}
        >
          {body}
        </button>
      ) : (
        <div className={tileClasses} title="Змінювати може лише автор">
          {body}
        </div>
      )}
      {open && (
        <ItemEditDialog
          mode="edit"
          kind={kind}
          item={item}
          photo={photo}
          userId={userId}
          confirmText={confirmText}
          onClose={() => setOpen(false)}
        />
      )}
    </li>
  );
}
