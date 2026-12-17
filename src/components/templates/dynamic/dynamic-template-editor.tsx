"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { useUnsavedChanges } from "@/components/navigation/unsaved-changes";
import { Button, buttonClasses } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { hintClasses, inputClasses, labelClasses } from "@/components/ui/form-controls";
import { InlineAlert } from "@/components/ui/inline-alert";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { deleteTemplate } from "@/app/(app)/templates/actions";
import { saveDynamicTemplate } from "@/app/(app)/templates/dynamic-actions";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";
import {
  describeMissing,
  describeRule,
  hasRuleWarnings,
  isRuleStateDirty,
  TEMPLATE_RULE_LIMITS,
  toDynamicPayload,
  validateRule,
  type RuleFormState,
  type RuleWarnings,
} from "@/lib/templates/rule";
import type { Album, Group, Member, Tag } from "@/lib/types/catalog";
import { DynamicPreview } from "./dynamic-preview";
import { RuleFields } from "./rule-fields";
import { useRulePreview } from "./use-rule-preview";

/** Форма динамічного темплейту: назва, опис, правило, живий перегляд праворуч (від xl) або під формою. */
export function DynamicTemplateEditor({
  mode,
  templateId,
  initial,
  userId,
  savesCount = 0,
  dropped,
  groups,
  members,
  albums,
  tags,
}: {
  mode: "create" | "edit";
  templateId?: string;
  initial: RuleFormState;
  /** Мій id: статуси колекції в перегляді. */
  userId: string;
  /** Скільки людей додали темплейт собі (для попередження при видаленні). */
  savesCount?: number;
  /** Що в правилі посилалось на видалене (його прибрано зі стану) — для попередження в режимі edit. */
  dropped?: RuleWarnings;
  groups: Group[];
  members: Member[];
  albums: Album[];
  tags: Tag[];
}) {
  const router = useRouter();
  const [baseline] = useState(initial);
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState(false);
  // «Оберіть гурт» показуємо лише після взаємодії з полем гурту (у edit — одразу, якщо гурт видалено).
  const [groupTouched, setGroupTouched] = useState(false);

  const rule = state.rule;
  const dirty = isRuleStateDirty(baseline, state);
  const guard = useUnsavedChanges(dirty && !saved);
  const hasDropped = dropped ? hasRuleWarnings(dropped) : false;
  const groupKind = groups.find((g) => g.id === rule.groupId)?.kind ?? null;
  const ruleErrors = validateRule(rule, { groupKind });
  const onlyWithoutPick = rule.albumMode === "only" && rule.albumIds.length === 0 && !rule.albumNone;
  const preview = useRulePreview({
    userId,
    rule,
    enabled: Boolean(rule.groupId) && !onlyWithoutPick,
  });
  const tooBig = preview.state === "ready" && preview.total > TEMPLATE_RULE_LIMITS.cardsTotal;
  const catalog = useMemo(() => ({ groups, members, albums, tags }), [groups, members, albums, tags]);
  const summary = rule.groupId ? describeRule(rule, catalog) : "";

  const titleMissing = state.title.trim() === "";
  const canSave =
    !pending && !saved && !titleMissing && ruleErrors.length === 0 && !tooBig && (mode === "create" || dirty || hasDropped);
  const backHref = mode === "edit" && templateId ? `/templates/${templateId}` : "/templates";

  function save() {
    setError(null);
    startTransition(async () => {
      const r = await saveDynamicTemplate(mode === "edit" ? (templateId ?? null) : null, toDynamicPayload(state));
      if (!r.ok) {
        setError(r.errors && r.errors.length > 0 ? r.errors : [r.message]);
        return;
      }
      guard.release();
      setSaved(true); // блокуємо повторне збереження до розмонтування
      router.push(`/templates/${r.id}`);
    });
  }

  function remove() {
    if (!templateId) return;
    setError(null);
    startTransition(async () => {
      guard.release();
      const r = await deleteTemplate(templateId);
      // Успіх = redirect на сервері; сюди доходимо лише з помилкою.
      guard.restore();
      setConfirmDelete(false);
      setError([r.message]);
    });
  }

  const deleteTitle = baseline.title.trim();
  const deleteMessage =
    savesCount > 0
      ? `Темплейт «${deleteTitle}» буде видалено назавжди. Додали: ${savesCount} — у них він теж зникне.`
      : `Темплейт «${deleteTitle}» буде видалено назавжди.`;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Sparkles}
        title={mode === "create" ? "Новий динамічний темплейт" : "Зміна правила темплейту"}
        description="Картки підбираються з каталогу за правилом, нові — додаються самі."
      />

      {mode === "edit" && dropped && hasDropped && (
        <InlineAlert tone="warning">
          Частина правила посилалась на видалене з каталогу ({describeMissing(dropped).join(", ")} — видалено); це
          прибрано. Перевірте правило й збережіть.
        </InlineAlert>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="min-w-0 space-y-6">
          <Panel as="div" className="space-y-4">
            <div>
              <label htmlFor="dyn-title" className={labelClasses}>
                Назва
              </label>
              <input
                id="dyn-title"
                type="text"
                value={state.title}
                maxLength={TEMPLATE_LIMITS.title}
                onChange={(e) => setState((s) => ({ ...s, title: e.target.value }))}
                className={inputClasses}
              />
            </div>
            <div>
              <label htmlFor="dyn-desc" className={labelClasses}>
                Опис <span className="font-normal text-muted">(необов&apos;язково)</span>
              </label>
              <textarea
                id="dyn-desc"
                rows={3}
                value={state.description}
                maxLength={TEMPLATE_LIMITS.description}
                onChange={(e) => setState((s) => ({ ...s, description: e.target.value }))}
                className={inputClasses}
              />
              <p className={hintClasses}>
                {[...state.description].length}/{TEMPLATE_LIMITS.description}
              </p>
            </div>
          </Panel>

          <Panel as="div" title="Правило" description="Між полями діє «і», усередині поля — «будь-який»." className="space-y-4">
            <RuleFields
              rule={rule}
              onChange={(next) => {
                if (next.groupId !== rule.groupId) setGroupTouched(true);
                setState((s) => ({ ...s, rule: next }));
              }}
              groups={groups}
              members={members}
              albums={albums}
              tags={tags}
              groupInvalid={!rule.groupId && (groupTouched || mode === "edit")}
            />
            {summary && (
              <p className="rounded-control border border-line bg-surface-2 px-3 py-2 text-sm text-fg">
                <span className="text-muted">Підсумок: </span>
                {summary}
              </p>
            )}
          </Panel>
        </div>

        <div className="min-w-0 xl:sticky xl:top-6">
          <DynamicPreview preview={preview} hasGroup={Boolean(rule.groupId)} />
        </div>
      </div>

      {error && (
        <InlineAlert tone="danger">
          <div className="space-y-1">
            {error.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
          </div>
        </InlineAlert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={!canSave}>
            {pending ? "Збереження…" : "Зберегти"}
          </Button>
          <Link href={backHref} className={buttonClasses({ variant: "secondary" })}>
            Скасувати
          </Link>
        </div>
        {dirty && (
          <p role="status" className="text-sm text-warning-ink">
            Є незбережені зміни
          </p>
        )}
        {mode === "edit" && (
          <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={pending}>
            Видалити темплейт
          </Button>
        )}
        {/* Порожня нова форма — без червоного тексту: підказка з'являється після першої зміни. */}
        {!canSave && !pending && !saved && (dirty || mode === "edit") && (titleMissing || ruleErrors.length > 0) && (
          <p className="w-full text-xs text-danger-ink">
            Зберегти не можна. {titleMissing ? "Потрібна назва." : `${ruleErrors[0]}.`}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Видалити темплейт?"
        message={deleteMessage}
        confirmLabel="Видалити темплейт"
        danger
        busy={pending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={remove}
      />
    </div>
  );
}
