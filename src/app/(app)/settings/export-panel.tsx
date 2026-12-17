"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { announce } from "@/lib/a11y/announce";
import { ExportAbortedError, exportErrorMessage } from "@/lib/export/errors";
import { exportZipName } from "@/lib/export/file-names";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { ExportClient } from "@/lib/export/fetch";
import { isLargeArchive, type ExportProgress, type ExportSummary } from "@/lib/export/run";

type State =
  | { phase: "idle" }
  | { phase: "running"; progress: ExportProgress | null; text: string }
  | { phase: "done"; summary: ExportSummary; text: string }
  | { phase: "error"; message: string };

function saveBlob(bytes: Uint8Array, name: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function progressRatio(p: ExportProgress | null): number | undefined {
  if (!p) return undefined;
  if (p.stage === "zip") return undefined;
  return p.total === 0 ? 1 : p.done / p.total;
}

export function ExportPanel({ username }: { username: string }) {
  const [state, setState] = useState<State>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const lastTextRef = useRef("");

  // Закрили сторінку/перейшли далі: не лишаємо завантаження фото у фоні.
  useEffect(() => () => controllerRef.current?.abort(), []);

  async function start() {
    const controller = new AbortController();
    controllerRef.current = controller;
    lastTextRef.current = "";
    setState({ phase: "running", progress: null, text: "Готую архів…" });
    try {
      // Динамічні імпорти: код експорту й fflate підвантажуються лише по кліку.
      const { runExport, describeProgress, doneMessage } = await import("@/lib/export/run");
      const { url } = getSupabaseEnv();
      const now = new Date();
      const { zip, summary } = await runExport({
        client: createClient() as unknown as ExportClient,
        supabaseUrl: url,
        exportedBy: username,
        signal: controller.signal,
        now,
        onProgress: (progress) => {
          const text = describeProgress(progress);
          // Для фото оновлюємо підпис не частіше ніж кожні 10 штук, щоб не засипати скрінрідер.
          const throttled = progress.stage === "photos" && progress.done % 10 !== 0 && progress.done !== progress.total;
          setState((prev) =>
            prev.phase === "running" ? { phase: "running", progress, text: throttled ? prev.text : text } : prev,
          );
        },
      });
      // Скасували, поки пакувався архів: файл не зберігаємо.
      if (controller.signal.aborted) throw new ExportAbortedError();
      saveBlob(zip, exportZipName(now));
      const text = doneMessage(summary);
      setState({ phase: "done", summary, text });
      announce(text);
    } catch (e) {
      if (e instanceof ExportAbortedError || controller.signal.aborted) {
        setState({ phase: "idle" });
        announce("Експорт скасовано");
      } else {
        const message = exportErrorMessage(e);
        setState({ phase: "error", message });
        announce(message);
      }
    } finally {
      controllerRef.current = null;
    }
  }

  const running = state.phase === "running";
  const ratio = running ? progressRatio(state.progress) : undefined;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Архів ZIP з усім каталогом, колекціями, темплейтами й фото. Зручно зберегти собі на диск про всяк випадок.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button icon={Download} onClick={start} disabled={running}>
          {running ? "Готую архів…" : "Завантажити архів"}
        </Button>
        {running ? (
          <Button variant="secondary" onClick={() => controllerRef.current?.abort()}>
            Скасувати
          </Button>
        ) : null}
      </div>
      {running ? (
        <div className="space-y-2">
          <progress
            max={ratio === undefined ? undefined : 1}
            value={ratio}
            aria-label="Прогрес експорту"
            aria-valuetext={state.text}
            className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-surface-2 [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-surface-2 [&::-webkit-progress-value]:bg-accent"
          />
          {state.progress?.stage === "zip" && isLargeArchive(state.progress.totalBytes) ? (
            <InlineAlert tone="warning">
              Фото займають понад 150 МБ, пакування може бути повільним і вимагати багато пам’яті. Закрийте зайві
              вкладки; на телефоні краще повторити на комп’ютері.
            </InlineAlert>
          ) : null}
        </div>
      ) : null}
      {/* Постійно змонтована live region: зміни тексту озвучуються, а не з’являються разом із блоком. */}
      <p aria-live="polite" className="min-h-5 text-[13px] text-muted">
        {running ? state.text : ""}
      </p>
      {state.phase === "done" ? (
        <div className="space-y-2">
          <InlineAlert tone="success">{state.text}</InlineAlert>
          {state.summary.missing.length > 0 ? (
            <InlineAlert tone="warning">
              Не вдалося завантажити {state.summary.missing.length} фото — архів створено без них. Список — у файлі
              manifest.json.
            </InlineAlert>
          ) : null}
        </div>
      ) : null}
      {state.phase === "error" ? <InlineAlert tone="danger">{state.message}</InlineAlert> : null}
    </div>
  );
}
