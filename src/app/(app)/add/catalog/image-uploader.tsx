"use client";

import { useState } from "react";
import imageCompression from "browser-image-compression";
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
import { removeCatalogImage, setCatalogImage } from "./actions";

const buttonClass =
  "cursor-pointer rounded-md border focus-within:ring-2 focus-within:ring-zinc-400 border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

/** Додає / замінює / прибирає обкладинку альбому або фото учасниці (лише для автора запису). */
export function ImageUploader({
  kind,
  id,
  userId,
  currentPath,
  label,
}: {
  kind: "album" | "member";
  id: string;
  userId: string;
  currentPath: string | null;
  /** Назва запису для aria-label кнопок. */
  label: string;
}) {
  const [busy, setBusy] = useState(false);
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

      const result = await setCatalogImage({ kind, id, path });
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
            className={`${buttonClass} disabled:opacity-50`}
          >
            Прибрати
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
