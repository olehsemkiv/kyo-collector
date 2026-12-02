"use client";

import { useEffect, useId, useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import {
  CARD_COMPRESSION_OPTIONS,
  CARD_JPEG_FALLBACK_OPTIONS,
  MAX_UPLOAD_BYTES,
  checkInputFile,
} from "@/lib/cards/storage";

export type PickedPhoto = { blob: Blob; previewUrl: string };

export function PhotoPicker({
  value,
  onChange,
  label,
  describedBy,
  invalid,
}: {
  value: PickedPhoto | null;
  onChange: (photo: PickedPhoto) => void;
  label: string;
  describedBy?: string;
  invalid?: boolean;
}) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<PickedPhoto | null>(value);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  // Звільняємо blob URL, коли форму закрито.
  useEffect(() => {
    return () => {
      if (latest.current) URL.revokeObjectURL(latest.current.previewUrl);
    };
  }, []);

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type || /^image\/(heic|heif)$/i.test(file.type)) {
      setError("Формат HEIC не підтримується — збережіть фото як JPEG або PNG");
      input.value = "";
      return;
    }
    const problem = checkInputFile(file);
    if (problem) {
      setError(problem);
      input.value = "";
      return;
    }
    setBusy(true);
    try {
      let blob: Blob = await imageCompression(file, CARD_COMPRESSION_OPTIONS);
      if (blob.type !== "image/webp") {
        // Браузер не вміє кодувати WebP: пробуємо JPEG.
        blob = await imageCompression(file, CARD_JPEG_FALLBACK_OPTIONS);
      }
      if (blob.type !== "image/webp" && blob.type !== "image/jpeg") {
        throw new Error("unsupported output type");
      }
      if (blob.size > MAX_UPLOAD_BYTES) {
        setError("Фото завелике навіть після стискання. Оберіть інше.");
        return;
      }
      if (!mounted.current) return;
      if (latest.current) URL.revokeObjectURL(latest.current.previewUrl);
      onChange({ blob, previewUrl: URL.createObjectURL(blob) });
    } catch {
      if (!mounted.current) return;
      setError("Не вдалося обробити фото. Спробуйте JPG або PNG.");
    } finally {
      setBusy(false);
      input.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <div className="inline-block rounded-md focus-within:ring-2 focus-within:ring-zinc-900 focus-within:ring-offset-2">
      <label
        htmlFor={inputId}
        className="inline-block cursor-pointer rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
      >
        {busy ? "Обробка фото…" : label}
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        onChange={onFile}
        disabled={busy}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className="sr-only"
      />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      {value && (
        <div className="space-y-1">
          <div className="relative aspect-[55/85] w-40 overflow-hidden rounded-md bg-zinc-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value.previewUrl}
              alt="Прев’ю нового фото"
              className="h-full w-full object-cover"
            />
          </div>
          <p className="text-xs text-zinc-500">
            {Math.max(1, Math.round(value.blob.size / 1024))} КБ
          </p>
        </div>
      )}
    </div>
  );
}
