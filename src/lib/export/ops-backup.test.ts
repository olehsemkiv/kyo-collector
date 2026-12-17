import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), "ops/backup", p), "utf8").replace(/\r\n/g, "\n");
/** Без рядків-коментарів (у них можна згадувати заборонене). */
const code = (text: string) =>
  text
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

describe("ops/backup (статично)", () => {
  const wf = read(".github/workflows/backup.yml");
  const dump = read("ops/dump.sh");
  const fetchStorage = read("ops/fetch-storage.sh");
  const verify = read("ops/verify.sh");

  it("workflow: розклад, ручний запуск, права, concurrency, timeout", () => {
    expect(wf).toMatch(/^on:\s*\n\s+schedule:\s*\n(\s+#.*\n)*\s+- cron:/m);
    expect(wf).toMatch(/^\s+workflow_dispatch:/m);
    expect(wf).toMatch(/^permissions:\s*\n\s+contents: write/m);
    expect(wf).toMatch(/^concurrency:/m);
    expect(wf).toMatch(/timeout-minutes:\s*\d+/);
  });

  it("жодного set -x і друку рядка підключення", () => {
    for (const [name, raw] of Object.entries({ wf, dump, fetchStorage, verify })) {
      const text = code(raw);
      expect(text, name).not.toMatch(/set\s+-[a-z]*x/);
      expect(text, name).not.toMatch(/(echo|printf|cat)[^\n]*\$\{?SUPABASE_DB_URL/);
    }
    expect(wf).not.toMatch(/ACTIONS_STEP_DEBUG/);
  });

  it("секрет лише на рівні кроків, що його потребують, і лише через secrets", () => {
    // Env рівня workflow — лише не секретні параметри pooler; секретів там немає.
    const topEnv = wf.match(/^env:\n((?:\s{2}.*\n)+)/m)?.[1] ?? "";
    expect(topEnv).not.toMatch(/secrets\./);
    expect(topEnv).toMatch(/DB_HOST:\s*\S+\.pooler\.supabase\.com/);
    expect(wf).not.toMatch(/^\s{4}env:/m);
    expect(wf.match(/secrets\.SUPABASE_DB_URL/g)?.length).toBe(4);
    expect(wf.match(/secrets\.SUPABASE_DB_PASSWORD/g)?.length).toBe(4);
    expect(wf).not.toMatch(/secrets\.(?!SUPABASE_DB_URL|SUPABASE_DB_PASSWORD)/);
  });

  it("лише офіційні actions, версія CLI закріплена", () => {
    const uses = [...wf.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
    // Закріплено повним SHA коміту (а не рухомим тегом).
    expect(uses.every((u) => /^(actions\/checkout|supabase\/setup-cli)@[0-9a-f]{40}$/.test(u!))).toBe(true);
    expect(uses).toHaveLength(2);
    expect(wf).toMatch(/@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
    expect(wf).toMatch(/version:\s*\d+\.\d+\.\d+/);
  });

  it("дамп даних виключає storage.objects і секретні таблиці auth", () => {
    for (const t of ["storage.objects", "auth.refresh_tokens", "auth.sessions", "auth.flow_state", "auth.one_time_tokens"]) {
      expect(dump).toContain(t);
    }
    expect(dump).toMatch(/--data-only/);
    expect(dump).toMatch(/--use-copy/);
    expect(dump).toMatch(/--role-only/);
  });

  it("fetch-storage.sh перевіряє шлях регуляркою й звіряє підсумки", () => {
    expect(fetchStorage).toContain("NAME_RE='^[0-9a-f-]+/[0-9a-z.-]+\\.(jpe?g|png|webp|gif|avif)$'");
    expect(fetchStorage).toContain("ALLOW_MASS_DELETE");
    expect(fetchStorage).toContain(".emptyFolderPlaceholder");
    expect(fetchStorage).toMatch(/--fail/);
    expect(fetchStorage).toMatch(/--retry 3/);
    expect(fetchStorage).toMatch(/xargs -P 4/);
    expect(fetchStorage).toMatch(/exit 1/);
  });

  it("verify.sh перевіряє COPY, виключені таблиці й кількість карток", () => {
    expect(verify).toContain("auth.users");
    expect(verify).toContain("public.cards");
    expect(verify).toMatch(/counts\.json/);
  });

  it("workflow маскує пароль перед дампом", () => {
    const mask = wf.indexOf("::add-mask::");
    expect(mask).toBeGreaterThan(0);
    expect(mask).toBeLessThan(wf.indexOf("name: Dump database"));
  });

  it("NAME_RE не пропускає вихід за межі папки", () => {
    const re = /^[0-9a-f-]+\/[0-9a-z.-]+\.(webp|jpg|png)$/;
    expect(re.test("aaaa-1111/bbbb.webp")).toBe(true);
    expect(re.test("../etc/passwd.webp")).toBe(false);
    expect(re.test("aaaa/../bbbb.webp")).toBe(false);
    expect(re.test("/abs/x.webp")).toBe(false);
    expect(re.test("a/b/c.webp")).toBe(false);
  });

  it("extras.sql читає каталоги й покриває політики storage і тригери auth.users", () => {
    const extras = read("ops/extras.sql");
    expect(extras).toMatch(/pg_policies/);
    expect(extras).toMatch(/pg_get_triggerdef/);
    expect(extras).toMatch(/nspname = 'auth'/);
  });

  it("усі потрібні файли на місці, shell-скрипти з LF", () => {
    for (const f of [".gitattributes", "README.md", "ops/counts.sql", "ops/manifest.sql", "ops/restore-storage.mjs", "ops/package.json", "ops/lib.sh"]) {
      expect(existsSync(join(process.cwd(), "ops/backup", f)), f).toBe(true);
    }
    expect(read(".gitattributes")).toMatch(/\*\.sh text eol=lf/);
  });
});
