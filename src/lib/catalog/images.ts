export const CATALOG_BUCKET = "catalog";

/** Шлях іммутабельний (нове фото = новий uuid), тому кешуємо на рік. */
export const CATALOG_CACHE_CONTROL = "31536000";

export const MAX_CATALOG_UPLOAD_BYTES = 512 * 1024;

export const CATALOG_COMPRESSION_OPTIONS = {
  maxSizeMB: 0.12,
  maxWidthOrHeight: 400,
  fileType: "image/webp",
  initialQuality: 0.8,
  useWebWorker: false,
};

export const CATALOG_JPEG_FALLBACK_OPTIONS = {
  ...CATALOG_COMPRESSION_OPTIONS,
  fileType: "image/jpeg",
};

export function catalogObjectPath(userId: string, uuid: string, mime: string): string {
  if (mime === "image/webp") return `${userId}/${uuid}.webp`;
  if (mime === "image/jpeg") return `${userId}/${uuid}.jpg`;
  throw new Error(`Непідтримуваний тип файлу: ${mime}`);
}

const FILE_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/;
const PATH_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/;

/** Формат шляху без перевірки власника (той самий шаблон, що й CHECK у БД). */
export function isCatalogPath(path: string): boolean {
  return PATH_RE.test(path);
}

export function isOwnCatalogPath(path: string, userId: string): boolean {
  if (!userId || !path.startsWith(`${userId}/`)) return false;
  return FILE_RE.test(path.slice(userId.length + 1)) && isCatalogPath(path);
}

export function catalogPublicUrl(supabaseUrl: string, path: string): string {
  const base = supabaseUrl.replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${CATALOG_BUCKET}/${path}`;
}
