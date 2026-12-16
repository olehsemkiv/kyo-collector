"use client";

import { dominantColor } from "./cover-color";

const SIZE = 48;

/**
 * Домінантний колір стиснутої обкладинки (мініатюра 48×48 на canvas). Будь-яка помилка або
 * відсутність API -> null: завантаження фото це не блокує.
 */
export async function extractCoverColor(blob: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(blob);
    try {
      const scale = Math.min(1, SIZE / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas: OffscreenCanvas | HTMLCanvasElement =
        typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = canvas.getContext("2d", { willReadFrequently: true }) as
        | OffscreenCanvasRenderingContext2D
        | CanvasRenderingContext2D
        | null;
      if (!ctx) return null;
      ctx.drawImage(bitmap, 0, 0, w, h);
      return dominantColor(ctx.getImageData(0, 0, w, h).data);
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}
