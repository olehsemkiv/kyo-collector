export const AVATAR_BUCKET = "avatars";

export const AVATAR_COMPRESSION_OPTIONS = {
  maxSizeMB: 0.2,
  maxWidthOrHeight: 640,
  fileType: "image/webp",
  useWebWorker: false,
};

export function avatarObjectPath(userId: string, now: number): string {
  return `${userId}/${now}.webp`;
}

const PUBLIC_MARKER = `/storage/v1/object/public/${AVATAR_BUCKET}/`;

/** Шлях об'єкта в bucket avatars з public URL; null для чужих/Google URL. */
export function storagePathFromPublicUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!parsed.pathname.startsWith(PUBLIC_MARKER)) return null;
  let path: string;
  try {
    path = decodeURIComponent(parsed.pathname.slice(PUBLIC_MARKER.length));
  } catch {
    return null;
  }
  return path || null;
}

export function isOwnAvatarUrl(
  url: string,
  userId: string,
  supabaseUrl: string,
): boolean {
  if (!userId) return false;
  let parsed: URL;
  let base: URL;
  try {
    parsed = new URL(url);
    base = new URL(supabaseUrl);
  } catch {
    return false;
  }
  if (parsed.origin !== base.origin) return false;
  const path = storagePathFromPublicUrl(url);
  if (!path) return false;
  const [folder, file, ...rest] = path.split("/");
  return folder === userId && rest.length === 0 && /^\d+\.webp$/.test(file ?? "");
}

/** Чи можна безпечно віддати URL у next/image (збігається з remotePatterns). */
export function isRenderableAvatarUrl(
  url: string | null | undefined,
  supabaseUrl: string | undefined,
): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.hostname === "lh3.googleusercontent.com") return true;
  if (!supabaseUrl) return false;
  try {
    const base = new URL(supabaseUrl);
    return (
      parsed.origin === base.origin && parsed.pathname.startsWith(PUBLIC_MARKER)
    );
  } catch {
    return false;
  }
}

/**
 * URL аватара під потрібний розмір. Google (`lh3.googleusercontent.com/...=s96-c`) віддає будь-який
 * розмір через суфікс `=s{px}-c`; решта URL (Supabase Storage, сміття) без змін.
 */
export function avatarSrcForSize(url: string, px: number): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "lh3.googleusercontent.com") return url;
  const size = `=s${Math.max(16, Math.round(px))}-c`;
  parsed.pathname = `${parsed.pathname.replace(/=s\d+(-c)?$/, "")}${size}`;
  return parsed.toString();
}
