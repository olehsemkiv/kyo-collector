export type NameValidation =
  | { ok: true; data: string }
  | { ok: false; errors: { name: string } };

export type AlbumInput = { title: string; year: number | null };

export type AlbumValidation =
  | { ok: true; data: AlbumInput }
  | { ok: false; errors: { title?: string; year?: string } };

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
}): AlbumValidation {
  const title = normalizeName(input.title);
  const yearRaw = input.year.trim();
  const errors: { title?: string; year?: string } = {};

  if (title.length < 1 || [...title].length > 100) {
    errors.title = "Назва альбому: від 1 до 100 символів";
  }

  let year: number | null = null;
  if (yearRaw !== "") {
    const n = /^\d{1,4}$/.test(yearRaw) ? Number(yearRaw) : NaN;
    if (!Number.isInteger(n) || n < 1990 || n > 2100) {
      errors.year = "Рік: ціле число від 1990 до 2100";
    } else {
      year = n;
    }
  }

  if (errors.title || errors.year) return { ok: false, errors };
  return { ok: true, data: { title, year } };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
