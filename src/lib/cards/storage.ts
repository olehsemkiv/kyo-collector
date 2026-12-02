export const CARD_BUCKET = "cards";

/** Шлях іммутабельний (нове фото = новий uuid), тому кешуємо на рік. */
export const CARD_CACHE_CONTROL = "31536000";

export const MAX_INPUT_BYTES = 15 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 1024 * 1024;

export const CARD_COMPRESSION_OPTIONS = {
  maxSizeMB: 0.25,
  maxWidthOrHeight: 1200,
  fileType: "image/webp",
  initialQuality: 0.8,
  useWebWorker: false,
};

export const CARD_JPEG_FALLBACK_OPTIONS = {
  ...CARD_COMPRESSION_OPTIONS,
  fileType: "image/jpeg",
};

/** Текст помилки для вхідного файлу або null, якщо файл прийнятний. */
export function checkInputFile(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith("image/")) return "Оберіть файл-зображення.";
  if (file.size > MAX_INPUT_BYTES) return "Файл завеликий (максимум 15 МБ).";
  return null;
}

export function cardObjectPath(userId: string, uuid: string, mime: string): string {
  if (mime === "image/webp") return `${userId}/${uuid}.webp`;
  if (mime === "image/jpeg") return `${userId}/${uuid}.jpg`;
  throw new Error(`Непідтримуваний тип файлу: ${mime}`);
}

const FILE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/;

/** Той самий шаблон, що й CHECK cards_image_path_check у БД. */
export function isOwnCardPath(path: string, userId: string): boolean {
  if (!userId || !path.startsWith(`${userId}/`)) return false;
  return FILE_RE.test(path.slice(userId.length + 1));
}

export function cardPublicUrl(supabaseUrl: string, path: string): string {
  const base = supabaseUrl.replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${CARD_BUCKET}/${path}`;
}
