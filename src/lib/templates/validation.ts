import { isUuid, normalizeName } from "@/lib/catalog/validation";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";

export type ValidTemplatePayload = {
  title: string;
  description: string | null;
  sections: { title: string; album_id: string | null; card_ids: string[] }[];
};

export type TemplatePayloadValidation =
  | { ok: true; data: ValidTemplatePayload }
  | { ok: false; errors: string[] };

const len = (s: string) => [...s].length;

/** Назва й опис (спільні для звичайного й динамічного темплейту): помилки додаються в `errors`. */
export function validateTitleDescription(
  r: Record<string, unknown>,
  errors: string[],
): { title: string; description: string | null } {
  let title = "";
  if (typeof r.title !== "string") errors.push("Назва: обов'язкове поле");
  else {
    title = normalizeName(r.title);
    if (len(title) < 1 || len(title) > TEMPLATE_LIMITS.title) {
      errors.push(`Назва: від 1 до ${TEMPLATE_LIMITS.title} символів`);
    }
  }

  let description: string | null = null;
  if (r.description !== undefined && r.description !== null) {
    if (typeof r.description !== "string") errors.push("Опис: некоректне значення");
    else {
      const d = r.description.replace(/\r\n?/g, "\n").trim();
      if (len(d) > TEMPLATE_LIMITS.description) {
        errors.push(`Опис: до ${TEMPLATE_LIMITS.description} символів`);
      } else if (d !== "") description = d;
    }
  }
  return { title, description };
}

/** Сервер не довіряє клієнту: перевіряє форму й ліміти, нормалізує рядки та uuid. */
export function validateTemplatePayload(raw: unknown): TemplatePayloadValidation {
  const errors: string[] = [];
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ["Некоректні дані"] };
  }
  const r = raw as Record<string, unknown>;

  const { title, description } = validateTitleDescription(r, errors);

  const sections: ValidTemplatePayload["sections"] = [];
  if (!Array.isArray(r.sections)) {
    errors.push("Розділи: некоректні дані");
  } else if (r.sections.length > TEMPLATE_LIMITS.sections) {
    errors.push(`Розділів не більше ${TEMPLATE_LIMITS.sections}`);
  } else {
    const seen = new Set<string>();
    let total = 0;
    r.sections.forEach((raw, i) => {
      const n = i + 1;
      if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        errors.push(`Розділ ${n}: некоректні дані`);
        return;
      }
      const s = raw as Record<string, unknown>;
      let sTitle = "";
      if (typeof s.title !== "string") errors.push(`Розділ ${n}: потрібна назва`);
      else {
        sTitle = normalizeName(s.title);
        if (len(sTitle) < 1 || len(sTitle) > TEMPLATE_LIMITS.title) {
          errors.push(`Розділ ${n}: назва від 1 до ${TEMPLATE_LIMITS.title} символів`);
        }
      }

      let albumId: string | null = null;
      if (s.album_id !== undefined && s.album_id !== null && s.album_id !== "") {
        if (typeof s.album_id === "string" && isUuid(s.album_id)) albumId = s.album_id.toLowerCase();
        else errors.push(`Розділ ${n}: некоректний альбом`);
      }

      const ids: string[] = [];
      if (!Array.isArray(s.card_ids)) {
        errors.push(`Розділ ${n}: некоректний список карток`);
      } else if (s.card_ids.length > TEMPLATE_LIMITS.cardsPerSection) {
        errors.push(`Розділ ${n}: не більше ${TEMPLATE_LIMITS.cardsPerSection} карток`);
      } else {
        for (const id of s.card_ids) {
          if (typeof id !== "string" || !isUuid(id)) {
            errors.push(`Розділ ${n}: некоректна картка`);
            break;
          }
          const low = id.toLowerCase();
          if (seen.has(low)) {
            errors.push(`Розділ ${n}: картка вже є в темплейті`);
            break;
          }
          seen.add(low);
          ids.push(low);
        }
        total += ids.length;
      }
      sections.push({ title: sTitle, album_id: albumId, card_ids: ids });
    });
    if (total > TEMPLATE_LIMITS.cardsTotal) {
      errors.push(`Карток у темплейті не більше ${TEMPLATE_LIMITS.cardsTotal}`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: { title, description, sections } };
}
