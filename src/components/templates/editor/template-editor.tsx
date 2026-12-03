"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { deleteTemplate, saveTemplate } from "@/app/(app)/templates/actions";
import {
  addCards,
  addSection,
  fillFromAlbum,
  isDirty,
  moveCard,
  moveSection,
  placements,
  removeCard,
  removeSection,
  renameSection,
  sectionsFromGroupAlbums,
  setDescription,
  setTitle,
  toPayload,
  totalCards,
  type AlbumRef,
  type EditorState,
  type PickedCard,
  type Skipped,
} from "@/lib/templates/editor-state";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";
import type { Album, Group, Member } from "@/lib/types/catalog";
import { GroupAlbumsPicker } from "./album-picker";
import { ConfirmDialog } from "./confirm-dialog";
import { SectionEditor } from "./section-editor";

const INPUT =
  "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";
const BTN =
  "min-h-9 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-800 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50";

function cardsWord(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "картка";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "картки";
  return "карток";
}

function skippedNote(s: Skipped): string | null {
  const parts: string[] = [];
  if (s.elsewhere > 0) {
    parts.push(`${s.elsewhere} ${cardsWord(s.elsewhere)} вже є в інших розділах — пропущено`);
  }
  if (s.limit > 0) {
    parts.push(`${s.limit} ${cardsWord(s.limit)} не додано через ліміт`);
  }
  return parts.length > 0 ? parts.join(". ") : null;
}

type Confirm =
  | { kind: "section"; key: string }
  | { kind: "delete" }
  | { kind: "nav"; href: string }
  | null;

export function TemplateEditor({
  mode,
  templateId,
  initial,
  savesCount = 0,
  groups,
  members,
  albums,
}: {
  mode: "create" | "edit";
  templateId?: string;
  initial: EditorState;
  /** Скільки людей додали темплейт собі (для попередження при видаленні). */
  savesCount?: number;
  groups: Group[];
  members: Member[];
  albums: Album[];
}) {
  const router = useRouter();
  const [baseline] = useState(initial);
  const [state, setState] = useState(initial);
  // Актуальний стан для асинхронних колбеків (після мережевого очікування `state` із замикання застарілий).
  const stateRef = useRef(initial);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string[] | null>(null);
  const [notice, setNotice] = useState<{ key: string | null; text: string } | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [saved, setSaved] = useState(false);
  const counter = useRef(0);
  const leaving = useRef(false);

  const dirty = isDirty(baseline, state);
  const total = totalCards(state);
  const nextKey = () => `n${++counter.current}`;
  const where = useMemo(() => placements(state), [state]);
  const backHref = mode === "edit" && templateId ? `/templates/${templateId}` : "/templates";

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (leaving.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  /** Єдиний спосіб змінити стан: рахує від актуального `stateRef`, а не від замикання. */
  function update<T extends { state: EditorState }>(fn: (st: EditorState) => T): T {
    const res = fn(stateRef.current);
    stateRef.current = res.state;
    setState(res.state);
    return res;
  }
  const edit = (fn: (st: EditorState) => EditorState) => void update((st) => ({ state: fn(st) }));

  function applyCards<T extends { state: EditorState; skipped: Skipped }>(
    fn: (st: EditorState) => T,
    noticeKey: string | null,
  ) {
    const res = update(fn);
    const text = skippedNote(res.skipped);
    setNotice(text ? { key: noticeKey, text } : null);
    return res;
  }

  // Клієнтська навігація (меню, Link) при незбережених змінах: власний діалог замість window.confirm.
  // Кнопку браузера «Назад» не ловимо (відоме обмеження).
  useEffect(() => {
    if (!dirty) return;
    const onClick = (e: MouseEvent) => {
      if (leaving.current || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setConfirm({ kind: "nav", href: url.pathname + url.search + url.hash });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [dirty]);

  function addNewSection() {
    const key = nextKey();
    edit((s) => addSection(s, key));
    setFocusKey(key);
    setNotice(null);
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const r = await saveTemplate(mode === "edit" ? (templateId ?? null) : null, toPayload(stateRef.current));
      if (!r.ok) {
        setError(r.errors && r.errors.length > 0 ? r.errors : [r.message]);
        return;
      }
      leaving.current = true;
      setSaved(true); // блокуємо повторне збереження до розмонтування
      router.push(`/templates/${r.id}`);
    });
  }

  function remove() {
    if (!templateId) return;
    setError(null);
    startTransition(async () => {
      leaving.current = true;
      const r = await deleteTemplate(templateId);
      // Успіх = redirect на сервері; сюди доходимо лише з помилкою.
      leaving.current = false;
      setConfirm(null);
      setError([r.message]);
    });
  }

  const missingTitles = state.sections.some((x) => x.title.trim() === "");
  const sectionsFull = state.sections.length >= TEMPLATE_LIMITS.sections;
  const deleteTitle = baseline.title.trim();
  const deleteMessage =
    savesCount > 0
      ? `Темплейт «${deleteTitle}» буде видалено назавжди. Додали: ${savesCount} — у них він теж зникне.`
      : `Темплейт «${deleteTitle}» буде видалено назавжди.`;
  const confirmedSection =
    confirm?.kind === "section" ? state.sections.find((s) => s.key === confirm.key) : undefined;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-zinc-900">
        {mode === "create" ? "Новий темплейт" : "Редагування темплейту"}
      </h1>

      <div className="space-y-4 rounded-lg border border-zinc-200 bg-white p-4">
        <div className="space-y-1">
          <label htmlFor="tpl-title" className="text-sm font-medium text-zinc-800">
            Назва
          </label>
          <input
            id="tpl-title"
            type="text"
            value={state.title}
            maxLength={TEMPLATE_LIMITS.title}
            onChange={(e) => edit((s) => setTitle(s, e.target.value))}
            className={INPUT}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="tpl-desc" className="text-sm font-medium text-zinc-800">
            Опис <span className="font-normal text-zinc-500">(необов&apos;язково)</span>
          </label>
          <textarea
            id="tpl-desc"
            rows={3}
            value={state.description}
            maxLength={TEMPLATE_LIMITS.description}
            onChange={(e) => edit((s) => setDescription(s, e.target.value))}
            className={INPUT}
          />
          <p className="text-xs text-zinc-500">
            {[...state.description].length}/{TEMPLATE_LIMITS.description}
          </p>
        </div>
      </div>

      <div className="space-y-2 rounded-lg border border-zinc-200 bg-white p-4">
        <h2 className="text-sm font-medium text-zinc-800">Розділи на кожен альбом гурту</h2>
        <p className="text-xs text-zinc-500">
          Створює розділ для кожного альбому, від старіших до новіших, і заповнює його картками.
        </p>
        <GroupAlbumsPicker
          groups={groups}
          albums={albums}
          disabled={sectionsFull}
          onCreate={(list: AlbumRef[], by: Map<string, PickedCard[]>) => {
            const res = applyCards((st) => sectionsFromGroupAlbums(st, list, by, nextKey), null);
            if (res.created === 0 && !skippedNote(res.skipped)) {
              setNotice({ key: null, text: "Нових розділів не створено" });
            }
          }}
        />
        {notice && notice.key === null && (
          <p role="status" className="text-xs text-amber-800">
            {notice.text}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-600">
          Розділів: {state.sections.length}/{TEMPLATE_LIMITS.sections} · карток: {total}/
          {TEMPLATE_LIMITS.cardsTotal}
        </p>
        {dirty && (
          <p role="status" className="text-sm text-amber-800">
            Є незбережені зміни
          </p>
        )}
      </div>

      {state.sections.length === 0 ? (
        <p className="text-sm text-zinc-600">Розділів ще немає. Додайте перший.</p>
      ) : (
        <div className="space-y-4">
          {state.sections.map((s, i) => {
            const elsewhere = new Map<string, string>();
            for (const [cardId, at] of where) {
              if (at.key !== s.key) elsewhere.set(cardId, at.title.trim() || "без назви");
            }
            return (
              <SectionEditor
                key={s.key}
                section={s}
                index={i}
                count={state.sections.length}
                totalCards={total}
                elsewhere={elsewhere}
                groups={groups}
                members={members}
                albums={albums}
                autoFocus={s.key === focusKey}
                fillNote={notice && notice.key === s.key ? notice.text : null}
                titleMissing={s.title.trim() === ""}
                onRename={(t) => edit((st) => renameSection(st, s.key, t))}
                onMove={(dir) => edit((st) => moveSection(st, s.key, dir))}
                onRemove={() =>
                  s.cards.length > 0
                    ? setConfirm({ kind: "section", key: s.key })
                    : edit((st) => removeSection(st, s.key))
                }
                onFill={(album, cards) => void applyCards((st) => fillFromAlbum(st, s.key, album, cards), s.key)}
                onToggleCard={(card, selected) => {
                  if (selected) edit((st) => removeCard(st, s.key, card.id));
                  else void applyCards((st) => addCards(st, s.key, [card]), s.key);
                }}
                onRemoveCard={(id) => edit((st) => removeCard(st, s.key, id))}
                onMoveCard={(id, dir) => edit((st) => moveCard(st, s.key, id, dir))}
              />
            );
          })}
        </div>
      )}

      <div>
        <button type="button" className={BTN} onClick={addNewSection} disabled={sectionsFull}>
          + Новий розділ
        </button>
        {sectionsFull && (
          <span className="ml-2 text-xs text-amber-800">
            Максимум {TEMPLATE_LIMITS.sections} розділів
          </span>
        )}
      </div>

      {error && (
        <div role="alert" className="space-y-1 text-sm text-red-700">
          {error.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={save}
            disabled={pending || saved || state.title.trim() === "" || missingTitles || (mode === "edit" && !dirty)}
            className="min-h-9 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Збереження…" : "Зберегти"}
          </button>
          {dirty ? (
            <button type="button" className={BTN} onClick={() => setConfirm({ kind: "nav", href: backHref })}>
              Скасувати
            </button>
          ) : (
            <Link href={backHref} className={`${BTN} inline-flex items-center`}>
              Скасувати
            </Link>
          )}
        </div>
        {missingTitles && (
          <p className="w-full text-xs text-red-700">Зберегти не можна: у всіх розділів має бути назва.</p>
        )}
        {mode === "edit" && (
          <button
            type="button"
            onClick={() => setConfirm({ kind: "delete" })}
            disabled={pending}
            className="min-h-9 rounded-md border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50"
          >
            Видалити темплейт
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirm?.kind === "section"}
        title="Видалити розділ?"
        message={`У розділі «${confirmedSection?.title.trim() || "без назви"}» ${confirmedSection?.cards.length ?? 0} ${cardsWord(confirmedSection?.cards.length ?? 0)}. Їх буде прибрано з темплейту (у каталозі вони лишаються).`}
        confirmLabel="Видалити розділ"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind === "section") {
            const key = confirm.key;
            edit((st) => removeSection(st, key));
          }
          setConfirm(null);
        }}
      />
      <ConfirmDialog
        open={confirm?.kind === "delete"}
        title="Видалити темплейт?"
        message={deleteMessage}
        confirmLabel="Видалити темплейт"
        danger
        busy={pending}
        onCancel={() => setConfirm(null)}
        onConfirm={remove}
      />
      <ConfirmDialog
        open={confirm?.kind === "nav"}
        title="Піти без збереження?"
        message="Незбережені зміни буде втрачено."
        confirmLabel="Піти"
        cancelLabel="Лишитись"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          if (confirm?.kind !== "nav") return;
          leaving.current = true;
          setConfirm(null);
          router.push(confirm.href);
        }}
      />
    </div>
  );
}
