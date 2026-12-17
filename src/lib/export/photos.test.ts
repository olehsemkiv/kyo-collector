import { describe, expect, it } from "vitest";
import { ExportAbortedError } from "./errors";
import { downloadPhotos } from "./photos";

const jobs = (n: number) => Array.from({ length: n }, (_, i) => ({ url: `https://x/${i}`, path: `p/${i}.webp` }));
const bytes = (n = 3) => new Response(new Uint8Array(n));
const noSleep = async () => {};

describe("downloadPhotos", () => {
  it("не більше N паралельних запитів", async () => {
    let active = 0;
    let max = 0;
    const fetchImpl = (async () => {
      active++;
      max = Math.max(max, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return bytes();
    }) as unknown as typeof fetch;
    const res = await downloadPhotos(jobs(20), { concurrency: 4, fetchImpl, sleep: noSleep });
    expect(Object.keys(res.files)).toHaveLength(20);
    expect(max).toBeLessThanOrEqual(4);
    expect(max).toBeGreaterThan(1);
  });

  it("повторює після 500 і вдається", async () => {
    let calls = 0;
    const fetchImpl = (async () => (++calls === 1 ? new Response("", { status: 500 }) : bytes())) as unknown as typeof fetch;
    const res = await downloadPhotos(jobs(1), { fetchImpl, sleep: noSleep });
    expect(calls).toBe(2);
    expect(res.missing).toEqual([]);
  });

  it("після вичерпання повторів → missing, експорт не падає", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response("", { status: 503 });
    }) as unknown as typeof fetch;
    const res = await downloadPhotos(jobs(1), { fetchImpl, retries: 2, sleep: noSleep });
    expect(calls).toBe(3);
    expect(res.missing).toEqual([{ path: "p/0.webp", url: "https://x/0", reason: "HTTP 503" }]);
    expect(res.files).toEqual({});
  });

  it("404 не повторюється", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response("", { status: 404 });
    }) as unknown as typeof fetch;
    const res = await downloadPhotos(jobs(1), { fetchImpl, sleep: noSleep });
    expect(calls).toBe(1);
    expect(res.missing).toHaveLength(1);
  });

  it("мережева помилка теж повторюється, а потім йде в missing", async () => {
    const fetchImpl = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const res = await downloadPhotos(jobs(1), { fetchImpl, sleep: noSleep });
    expect(res.missing[0]?.reason).toBe("Failed to fetch");
  });

  it("abort зупиняє нові завдання", async () => {
    const c = new AbortController();
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      if (calls === 2) c.abort();
      return bytes();
    }) as unknown as typeof fetch;
    await expect(
      downloadPhotos(jobs(50), { concurrency: 1, fetchImpl, signal: c.signal, sleep: noSleep }),
    ).rejects.toBeInstanceOf(ExportAbortedError);
    expect(calls).toBeLessThan(5);
  });

  it("повідомляє прогрес", async () => {
    const seen: number[] = [];
    const fetchImpl = (async () => bytes()) as unknown as typeof fetch;
    await downloadPhotos(jobs(3), { fetchImpl, onProgress: (d) => seen.push(d), sleep: noSleep });
    expect(seen).toEqual([0, 1, 2, 3]);
  });
});
