/** Імена файлів і шляхи в ZIP. Чиста логіка без імпортів Supabase/DOM. */

export const SEGMENT_MAX = 60;
export const WHOLE_GROUP_LABEL = "Уся група";
export const NO_ALBUM_FOLDER = "Інше";

const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

function trimEdges(s: string): string {
  return s.replace(/^[\s.]+/, "").replace(/[\s.]+$/, "");
}

/** Обрізає до `max` символів Unicode (суррогатні пари не розриваються). */
function truncateChars(s: string, max: number): string {
  const chars = Array.from(s);
  return chars.length <= max ? s : chars.slice(0, max).join("");
}

/**
 * Безпечний сегмент шляху для Windows/macOS/Linux: без заборонених символів, крапок і пробілів
 * на краях, зарезервованих імен (CON, NUL…), до 60 символів. Кирилиця й корейська лишаються.
 */
export function exportFileName(name: string | null | undefined, fallback = "Без назви"): string {
  let s = (name ?? "").normalize("NFC").replace(FORBIDDEN, "_").replace(/\s+/g, " ");
  s = trimEdges(s);
  s = trimEdges(truncateChars(s, SEGMENT_MAX));
  if (!s) return fallback;
  // Windows резервує й «CON.txt»: дивимось на частину до першої крапки.
  if (RESERVED.test(s.split(".")[0] ?? "")) s = truncateChars(`_${s}`, SEGMENT_MAX);
  return s;
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

/** Розширення з шляху в Storage; за замовчуванням webp. */
export function extensionOf(path: string): string {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(path);
  return m ? m[1]!.toLowerCase() : "webp";
}

/** Реєстр зайнятих шляхів: гарантує унікальність без урахування регістру (Windows). */
export class PathRegistry {
  private readonly used = new Set<string>();

  claim(path: string): string {
    let candidate = path;
    if (this.used.has(candidate.toLowerCase())) {
      const dot = path.lastIndexOf(".");
      const stem = dot > path.lastIndexOf("/") ? path.slice(0, dot) : path;
      const ext = stem.length === path.length ? "" : path.slice(dot);
      let n = 2;
      do {
        candidate = `${stem} (${n})${ext}`;
        n += 1;
      } while (this.used.has(candidate.toLowerCase()));
    }
    this.used.add(candidate.toLowerCase());
    return candidate;
  }
}

/** Обрізає до `maxBytes` байт UTF-8 за кодовими точками (суррогатні пари не розриваються). */
function truncateBytes(s: string, maxBytes: number): string {
  const enc = new TextEncoder();
  let out = "";
  let used = 0;
  for (const ch of s) {
    const n = enc.encode(ch).length;
    if (used + n > maxBytes) break;
    out += ch;
    used += n;
  }
  return out;
}

export const FILE_NAME_MAX_BYTES = 255;

/** `<назва> - <id8>.<ext>`; усе ім'я файлу ≤ 255 байт UTF-8 (ліміт ext4/APFS), суфікс завжди цілий. */
function leaf(label: string, id: string, ext: string): string {
  const suffix = ` - ${shortId(id)}.${ext}`;
  const room = FILE_NAME_MAX_BYTES - new TextEncoder().encode(suffix).length;
  const base = trimEdges(truncateBytes(exportFileName(label), room)) || "Без назви";
  return base + suffix;
}

export function photoPathForCard(p: {
  id: string;
  groupName: string;
  albumTitle: string | null;
  memberLabel: string | null;
  caption: string;
  imagePath: string;
}): string {
  const who = p.memberLabel ?? WHOLE_GROUP_LABEL;
  return [
    "photos/cards",
    exportFileName(p.groupName),
    exportFileName(p.albumTitle ?? NO_ALBUM_FOLDER),
    leaf(`${who} - ${p.caption}`, p.id, extensionOf(p.imagePath)),
  ].join("/");
}

export function photoPathForGroup(p: { id: string; name: string; photoPath: string }): string {
  return `photos/catalog/groups/${leaf(p.name, p.id, extensionOf(p.photoPath))}`;
}

export function photoPathForMember(p: {
  id: string;
  groupName: string;
  name: string;
  photoPath: string;
}): string {
  return `photos/catalog/members/${exportFileName(p.groupName)}/${leaf(p.name, p.id, extensionOf(p.photoPath))}`;
}

export function photoPathForAlbum(p: {
  id: string;
  groupName: string;
  title: string;
  coverPath: string;
}): string {
  return `photos/catalog/albums/${exportFileName(p.groupName)}/${leaf(p.title, p.id, extensionOf(p.coverPath))}`;
}

export function photoPathForAvatar(p: { username: string; avatarPath: string }): string {
  return `photos/avatars/${exportFileName(p.username)}.${extensionOf(p.avatarPath)}`;
}

export function collectionCsvPath(username: string): string {
  return `csv/collection-${exportFileName(username, "user")}.csv`;
}

/** `kyo-collector-export-YYYY-MM-DD.zip` за локальною датою. */
export function exportZipName(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `kyo-collector-export-${y}-${m}-${d}.zip`;
}
