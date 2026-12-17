import { ExportAbortedError, throwIfAborted } from "./errors";
import type { MissingPhoto, PhotoJob } from "./types";

export type DownloadOptions = {
  concurrency?: number;
  retries?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  fetchImpl?: typeof fetch;
  /** Пауза перед повтором (ін'єкція для тестів). */
  sleep?: (ms: number) => Promise<void>;
  retryDelayMs?: number;
};

export type DownloadResult = {
  files: Record<string, Uint8Array>;
  missing: MissingPhoto[];
};

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

class PermanentError extends Error {}

async function fetchOnce(url: string, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<Uint8Array> {
  const res = await fetchImpl(url, { signal });
  if (!res.ok) {
    const msg = `HTTP ${res.status}`;
    // 4xx (крім 408/429) повтор не виправить.
    if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
      throw new PermanentError(msg);
    }
    throw new Error(msg);
  }
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Завантажує фото з обмеженим паралелізмом і повторами. Невдале фото не валить експорт:
 * потрапляє в `missing`. Скасування зупиняє нові завдання й кидає ExportAbortedError.
 */
export async function downloadPhotos(jobs: readonly PhotoJob[], options: DownloadOptions = {}): Promise<DownloadResult> {
  const concurrency = Math.max(1, options.concurrency ?? 6);
  const retries = options.retries ?? 2;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const delay = options.retryDelayMs ?? 600;
  const files: Record<string, Uint8Array> = {};
  const missing: MissingPhoto[] = [];
  let next = 0;
  let done = 0;
  options.onProgress?.(0, jobs.length);

  async function run(job: PhotoJob): Promise<void> {
    let reason = "";
    for (let attempt = 0; attempt <= retries; attempt++) {
      throwIfAborted(options.signal);
      try {
        files[job.path] = await fetchOnce(job.url, fetchImpl, options.signal);
        return;
      } catch (e) {
        if (options.signal?.aborted) throw new ExportAbortedError();
        reason = e instanceof Error ? e.message : String(e);
        if (e instanceof PermanentError || attempt === retries) break;
        await sleep(delay * (attempt + 1));
      }
    }
    missing.push({ path: job.path, url: job.url, reason });
  }

  async function worker(): Promise<void> {
    while (next < jobs.length) {
      throwIfAborted(options.signal);
      const job = jobs[next++]!;
      await run(job);
      done += 1;
      options.onProgress?.(done, jobs.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  throwIfAborted(options.signal);
  return { files, missing };
}
