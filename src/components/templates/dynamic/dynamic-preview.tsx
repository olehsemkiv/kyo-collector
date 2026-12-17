import { CardImage } from "@/components/card-image";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Panel } from "@/components/ui/panel";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import { TEMPLATE_RULE_LIMITS } from "@/lib/templates/rule";
import type { RuleItem } from "@/lib/types/template";
import type { RulePreviewState } from "./use-rule-preview";

function cardsWord(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "картка";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "картки";
  return "карток";
}

/** «Love Dive · 12, Eleven · 8, Інше · 3» за показаними картками (порядок як у списку). */
export function previewBreakdown(items: readonly RuleItem[]): { title: string; count: number }[] {
  const out: { title: string; count: number }[] = [];
  const at = new Map<string, number>();
  for (const it of items) {
    const key = it.album_id ?? "none";
    const i = at.get(key);
    if (i === undefined) {
      at.set(key, out.length);
      out.push({ title: it.album_title ?? NO_ALBUM_LABEL, count: 1 });
    } else out[i].count++;
  }
  return out;
}

/** Живий перегляд правила: скільки карток підходить і які (перші 60). */
export function DynamicPreview({ preview, hasGroup }: { preview: RulePreviewState; hasGroup: boolean }) {
  const { state, items, total, refreshing } = preview;
  const shown = items.length;
  const tooBig = state === "ready" && total > TEMPLATE_RULE_LIMITS.cardsTotal;
  const breakdown = previewBreakdown(items);
  return (
    <Panel as="aside" title="Перегляд" className="space-y-3">
      {state === "idle" ? (
        <p className="text-sm text-muted">
          {hasGroup ? "Оберіть хоча б один альбом або «Інше»" : "Оберіть гурт, щоб побачити картки"}
        </p>
      ) : state === "loading" && !refreshing ? (
        <p className="text-sm text-muted">Завантаження…</p>
      ) : state === "error" ? (
        <p className="text-sm text-danger-ink">Не вдалося завантажити перегляд</p>
      ) : (
        <div className={refreshing ? "space-y-3 opacity-60 interactive" : "space-y-3"} aria-busy={refreshing || undefined}>
          <p className="text-sm text-fg" aria-live="polite">
            Зараз підходить: <strong className="font-semibold tabular-nums">{total}</strong> {cardsWord(total)}
          </p>
          {total === 0 && (
            <p className="text-sm text-muted">
              Зараз під правило не підходить жодна картка. Темплейт можна зберегти — картки з&apos;являться, коли їх
              додадуть у каталог.
            </p>
          )}
          {tooBig && (
            <InlineAlert tone="warning">
              Забагато карток ({total}): максимум {TEMPLATE_RULE_LIMITS.cardsTotal} — звузьте правило
            </InlineAlert>
          )}
          {breakdown.length > 0 && (
            <p className="text-xs text-muted">
              {breakdown.map((b) => `${b.title} · ${b.count}`).join(", ")}
              {total > shown ? "…" : ""}
            </p>
          )}
          {shown > 0 && (
            <ul className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-4 2xl:grid-cols-5" aria-label="Картки за правилом">
              {items.map((it) => (
                <li key={it.card_id} className="min-w-0">
                  <CardImage path={it.image_path} alt={it.caption} sizes="72px" />
                </li>
              ))}
            </ul>
          )}
          {total > shown && shown > 0 && (
            <p className="text-xs text-muted">
              Показано {shown} з {total}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
