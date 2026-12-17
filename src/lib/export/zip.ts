import { ExportError } from "./errors";

/**
 * ZIP з текстових файлів (стискаються, level 6) і фото (вже стиснуті, зберігаються без стиснення,
 * level 0). fflate підвантажується динамічно, лише під час експорту.
 */
export async function createZip(
  textFiles: Record<string, string>,
  photoFiles: Record<string, Uint8Array>,
): Promise<Uint8Array> {
  try {
    const { zipSync, strToU8 } = await import("fflate");
    const entries: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
    for (const [path, text] of Object.entries(textFiles)) entries[path] = [strToU8(text), { level: 6 }];
    for (const [path, data] of Object.entries(photoFiles)) entries[path] = [data, { level: 0 }];
    return zipSync(entries);
  } catch (e) {
    throw new ExportError("zip", e instanceof Error ? e.message : "zip", { cause: e });
  }
}
