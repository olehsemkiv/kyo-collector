"use client";

import { useState } from "react";
import imageCompression from "browser-image-compression";
import { buttonClasses } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { checkInputFile } from "@/lib/cards/storage";
import {
  CATALOG_BUCKET,
  CATALOG_CACHE_CONTROL,
  CATALOG_COMPRESSION_OPTIONS,
  CATALOG_JPEG_FALLBACK_OPTIONS,
  MAX_CATALOG_UPLOAD_BYTES,
  catalogObjectPath,
} from "@/lib/catalog/images";
import { extractCoverColor } from "@/lib/catalog/cover-color-browser";
import { removeCatalogImage, setCatalogImage } from "./actions";

const buttonClass = buttonClasses({
  variant: "secondary",
  size: "sm",
  className: "cursor-pointer has-[:focus-visible]:focus-ring",
});

/** Додає / замінює / прибирає обкладинку альбому, фото учасниці або фото гурту (лише для автора запису). */
export function ImageUploader({
  kind,
  id,
  userId,
  currentPath,
  label,
  onBusyChange,
}: {
  kind: "album" | "member" | "group";
  id: string;
  userId: string;
  currentPath: string | null;
  /** Назва запису для aria-label кнопок. */
  label: string;
  /** Повідомляє батька про початок/кінець обробки й завантаження (модалка не закривається під час аплоаду). */
  onBusyChange?: (busy: boolean) => void;
}) {
  const [busy, setBusyState] = useState(false);
  const setBusy = (v: boolean) => {
    setBusyState(v);
    onBusyChange?.(v);
  };
  const [error, setError] = useState<string | null>(null);

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    const problem = checkInputFile(file);
    if (problem) {
      setError(problem);
      input.value = "";
      return;
    }
    setBusy(true);
    const supabase = createClient();
    try {
      let blob: Blob = await imageCompression(file, CATALOG_COMPRESSION_OPTIONS);
      if (blob.type !== "image/webp") {
        // Браузер не вміє кодувати WebP: пробуємо JPEG.
        blob = await imageCompression(file, CATALOG_JPEG_FALLBACK_OPTIONS);
      }
      if (blob.type !== "image/webp" && blob.type !== "image/jpeg") {
        throw new Error("unsupported output type");
      }
      if (blob.size > MAX_CATALOG_UPLOAD_BYTES) {
        setError("Фото завелике навіть після стискання. Оберіть інше.");
        return;
      }
      const path = catalogObjectPath(userId, crypto.randomUUID(), blob.type);
      const { error: uploadError } = await supabase.storage
        .from(CATALOG_BUCKET)
        .upload(path, blob, {
          contentType: blob.type,
          upsert: false,
          cacheControl: CATALOG_CACHE_CONTROL,
        });
      if (uploadError) throw uploadError;

      // Колір шматка діаграми — лише для обкладинок альбомів; помилка обчислення не блокує завантаження.
      const color = kind === "album" ? await extractCoverColor(blob) : null;
      const result = await setCatalogImage({ kind, id, path, color });
      if (result.status === "error") {
        // Дія повернула помилку (запис не змінено): прибираємо щойно завантажений файл.
        await supabase.storage.from(CATALOG_BUCKET).remove([path]);
        setError(result.message);
      }
    } catch {
      // Виняток не видаляє файл: невідомо, чи дійшов запит до сервера (як у формі картки).
      setError("Не вдалося завантажити фото. Спробуйте інше.");
    } finally {
      setBusy(false);
      input.value = "";
    }
  }

  async function onRemove() {
    setError(null);
    setBusy(true);
    try {
      const result = await removeCatalogImage({ kind, id });
      if (result.status === "error") setError(result.message);
    } catch {
      setError("Не вдалося прибрати фото. Спробуйте ще раз.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-1">
        <label className={`${buttonClass} ${busy ? "opacity-50" : ""}`}>
          {busy ? "Обробка…" : currentPath ? "Замінити" : "Додати фото"}
          <input
            type="file"
            aria-label={`${currentPath ? "Замінити" : "Додати"} фото «${label}»`}
            accept="image/*"
            onChange={onChange}
            disabled={busy}
            className="sr-only"
          />
        </label>
        {currentPath && (
          <button
            type="button"
            onClick={onRemove}
            disabled={busy}
            aria-label={`Прибрати фото «${label}»`}
            className={buttonClass}
          >
            Прибрати
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
