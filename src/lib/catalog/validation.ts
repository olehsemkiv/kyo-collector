export type NameValidation =
  | { ok: true; data: string }
  | { ok: false; errors: { name: string } };

export type AlbumInput = { title: string; year: number | null; releaseDate: string | null };

export type AlbumValidation =
  | { ok: true; data: AlbumInput }
  | { ok: false; errors: { title?: string; year?: string; releaseDate?: string } };

export type GroupKindValidation =
  | { ok: true; data: "group" | "solo" }
  | { ok: false; errors: { kind: string } };

/** '' -> 'group'; інакше лише 'group' / 'solo'. */
export function validateGroupKind(value: string): GroupKindValidation {
  if (value === "" || value === "group") return { ok: true, data: "group" };
  if (value === "solo") return { ok: true, data: "solo" };
  return { ok: false, errors: { kind: "Некоректний тип" } };
}

const DATE_RE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;

/** Реальна календарна дата YYYY-MM-DD (без new Date(str): уникаємо UTC-зсуву). */
function parseIsoDate(value: string): { y: number; m: number; d: number } | null {
  const m = DATE_RE.exec(value);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return { y, m: mo, d };
}

/** trim + схлопування пробілів. */
export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function validateName(value: string, max: number, label: string): NameValidation {
  const name = normalizeName(value);
  if (name.length < 1 || [...name].length > max) {
    return { ok: false, errors: { name: `${label}: від 1 до ${max} символів` } };
  }
  return { ok: true, data: name };
}

export function validateGroupName(value: string): NameValidation {
  return validateName(value, 50, "Назва групи");
}

export function validateMemberName(value: string): NameValidation {
  return validateName(value, 50, "Ім’я учасниці");
}

export function validateTagName(value: string): NameValidation {
  return validateName(value, 30, "Назва тегу");
}

export function validateAlbumInput(input: {
  title: string;
  year: string;
  releaseDate?: string;
}): AlbumValidation {
  const title = normalizeName(input.title);
  const yearRaw = input.year.trim();
  const dateRaw = (input.releaseDate ?? "").trim();
  const errors: { title?: string; year?: string; releaseDate?: string } = {};

  if (title.length < 1 || [...title].length > 100) {
    errors.title = "Назва альбому: від 1 до 100 символів";
  }

  let year: number | null = null;
  if (yearRaw !== "") {
    const n = /^[0-9]{1,4}$/.test(yearRaw) ? Number(yearRaw) : NaN;
    if (!Number.isInteger(n) || n < 1990 || n > 2100) {
      errors.year = "Рік: ціле число від 1990 до 2100";
    } else {
      year = n;
    }
  }

  let releaseDate: string | null = null;
  if (dateRaw !== "") {
    const parsed = parseIsoDate(dateRaw);
    if (!parsed || parsed.y < 1990 || parsed.y > 2100) {
      errors.releaseDate = "Дата: коректна дата між 1990 і 2100";
    } else if (!errors.year) {
      if (year === null) year = parsed.y;
      else if (year !== parsed.y) errors.releaseDate = "Рік не збігається з датою";
      releaseDate = dateRaw;
    }
  }

  if (errors.title || errors.year || errors.releaseDate) return { ok: false, errors };
  return { ok: true, data: { title, year, releaseDate } };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
