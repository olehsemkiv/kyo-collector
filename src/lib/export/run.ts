import { buildExport, manifestFile } from "./build";
import { throwIfAborted } from "./errors";
import { fetchExportRaw, type ExportClient } from "./fetch";
import { downloadPhotos } from "./photos";
import type { MissingPhoto } from "./types";
import { createZip } from "./zip";

export type ExportProgress =
  | { stage: "data"; done: number; total: number }
  | { stage: "photos"; done: number; total: number }
  | { stage: "zip"; totalBytes?: number };

/** Понад стільки фото в пам'яті пакування може впертися в ліміти браузера (особливо на телефоні). */
export const LARGE_ARCHIVE_BYTES = 150 * 1024 * 1024;

export function isLargeArchive(totalBytes: number | undefined): boolean {
  return (totalBytes ?? 0) > LARGE_ARCHIVE_BYTES;
}

export type ExportSummary = { cards: number; photos: number; missing: MissingPhoto[]; bytes: number };

export async function runExport(p: {
  client: ExportClient;
  supabaseUrl: string;
  exportedBy: string | null;
  signal?: AbortSignal;
  onProgress?: (progress: ExportProgress) => void;
  fetchImpl?: typeof fetch;
  now?: Date;
}): Promise<{ zip: Uint8Array; summary: ExportSummary }> {
  const raw = await fetchExportRaw(p.client, {
    signal: p.signal,
    onProgress: (done, total) => p.onProgress?.({ stage: "data", done, total }),
  });
  const built = buildExport(raw, {
    supabaseUrl: p.supabaseUrl,
    exportedAt: p.now ?? new Date(),
    exportedBy: p.exportedBy,
  });
  const downloaded = await downloadPhotos(built.photos, {
    signal: p.signal,
    fetchImpl: p.fetchImpl,
    onProgress: (done, total) => p.onProgress?.({ stage: "photos", done, total }),
  });
  throwIfAborted(p.signal);
  let totalBytes = 0;
  for (const data of Object.values(downloaded.files)) totalBytes += data.byteLength;
  p.onProgress?.({ stage: "zip", totalBytes });
  const files = {
    ...built.files,
    "manifest.json": manifestFile(built.manifest, downloaded.missing),
  };
  const zip = await createZip(files, downloaded.files);
  return {
    zip,
    summary: {
      cards: raw.cards.length,
      photos: Object.keys(downloaded.files).length,
      missing: downloaded.missing,
      bytes: zip.byteLength,
    },
  };
}

/** Підпис прогресу для інтерфейсу. */
export function describeProgress(p: ExportProgress): string {
  if (p.stage === "data") return `Читаю дані… (${Math.min(p.done + 1, p.total)}/${p.total})`;
  if (p.stage === "photos") return `Завантажую фото: ${p.done} з ${p.total}`;
  return "Пакую архів…";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
}

export function doneMessage(s: ExportSummary): string {
  return `Готово: ${s.cards} карток, ${s.photos} фото, ${formatBytes(s.bytes)}`;
}
