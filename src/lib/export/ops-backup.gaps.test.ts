import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const ROOT = join(process.cwd(), "ops/backup");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
const code = (t: string) => t.split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
const scripts = readdirSync(join(ROOT, "ops")).filter((f) => f.endsWith(".sh"));

const probe = spawnSync("bash", ["--version"], { encoding: "utf8" });
const hasBash = probe.status === 0 && /GNU bash/.test(probe.stdout);
const bashIt = hasBash ? it : it.skip;

const REF = "abcdefghijklmnopqrst"; // 20 символів
const FAKE_URL = `postgresql://postgres.${REF}:SuperSecretPw123@aws-0-eu.pooler.supabase.com:5432/postgres`;

const tmpDirs: string[] = [];
function copyOps(): string {
  const d = mkdtempSync(join(tmpdir(), "kyo-ops-"));
  tmpDirs.push(d);
  cpSync(ROOT, d, { recursive: true });
  return d;
}
afterAll(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});
const sh = (cwd: string, args: string[], env: Record<string, string> = {}) =>
  spawnSync("bash", args, { cwd, encoding: "utf8", env: { ...process.env, ...env }, timeout: 60_000 });

describe("ops/backup: синтаксис і гігієна скриптів", () => {
  it("знайдено принаймні dump/fetch-storage/verify/lib", () => {
    expect(scripts.sort()).toEqual(expect.arrayContaining(["dump.sh", "fetch-storage.sh", "lib.sh", "verify.sh"]));
  });

  for (const s of scripts) {
    bashIt(`bash -n ops/${s}`, () => {
      const r = sh(ROOT, ["-n", `ops/${s}`]);
      expect(r.stderr).toBe("");
      expect(r.status).toBe(0);
    });
    it(`ops/${s}: shebang, LF, без CRLF`, () => {
      const raw = readFileSync(join(ROOT, "ops", s), "utf8");
      expect(raw.startsWith("#!/usr/bin/env bash")).toBe(true);
      expect(raw).not.toContain("\r");
    });
  }

  it("виконувані скрипти (крім lib) мають set -euo pipefail", () => {
    for (const s of scripts.filter((x) => x !== "lib.sh")) expect(read(`ops/${s}`), s).toMatch(/^set -euo pipefail$/m);
  });

  it("restore-storage.mjs синтаксично коректний (node --check)", () => {
    const r = spawnSync(process.execPath, ["--check", join(ROOT, "ops/restore-storage.mjs")], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });

  it("restore-storage.mjs: той самий NAME_RE і захист від перезапису вихідного проєкту", () => {
    const m = read("ops/restore-storage.mjs");
    expect(m).toContain("const NAME_RE = /^[0-9a-f-]+\\/[0-9a-z.-]+\\.(jpe?g|png|webp|gif|avif)$/;");
    expect(m).toContain(".emptyFolderPlaceholder");
    expect(m).toContain("--allow-same-project");
    // ключ не друкується
    expect(code(m)).not.toMatch(/console\.\w+\([^)]*\bkey\b/);
  });
});

describe("ops/backup: workflow (статично, прогалини)", () => {
  const wf = read(".github/workflows/backup.yml");
  const lines = wf.split("\n");

  it("cron валідний (5 полів) і раз на тиждень", () => {
    const m = /- cron:\s*"([^"]+)"/.exec(wf);
    expect(m).not.toBeNull();
    const f = m![1]!.split(/\s+/);
    expect(f).toHaveLength(5);
    expect(f[4]).toMatch(/^[0-6]$/); // конкретний день тижня
    expect(f[2]).toBe("*");
    expect(f[3]).toBe("*");
  });

  it("є і schedule, і workflow_dispatch; permissions мінімальні: тільки contents: write", () => {
    expect(wf).toMatch(/^\s+schedule:/m);
    expect(wf).toMatch(/^\s+workflow_dispatch:/m);
    const idx = lines.findIndex((l) => /^permissions:/.test(l));
    const block: string[] = [];
    for (const l of lines.slice(idx + 1)) {
      if (!/^\s+\S/.test(l)) break;
      block.push(l.trim());
    }
    expect(block).toEqual(["contents: write"]);
  });

  it("concurrency не скасовує поточний бекап", () => {
    expect(wf).toMatch(/concurrency:\s*\n\s+group:\s*\S+\s*\n\s+cancel-in-progress:\s*false/);
  });

  it("секрет передається лише через env кроку, ніколи не в run: чи у аргументах", () => {
    for (const [i, l] of lines.entries()) {
      if (!l.includes("secrets.SUPABASE_DB_URL")) continue;
      expect(l.trim(), `рядок ${i + 1}`).toMatch(/^SUPABASE_DB_URL:\s*\$\{\{ secrets\.SUPABASE_DB_URL \}\}$/);
      // найближчий попередній ключ — env:
      const prev = lines.slice(0, i).reverse().find((x) => /^\s+\w[\w-]*:/.test(x) && !/^\s{10,}SUPABASE/.test(x));
      expect(prev?.trim(), `рядок ${i + 1}`).toBe("env:");
    }
    // в run-блоках немає inline-секрету
    expect(code(wf)).not.toMatch(/run:.*\$\{\{\s*secrets/);
  });

  it("не друкує секрет, не вмикає xtrace/debug, не використовує pull_request-тригер із секретами", () => {
    const c = code(wf);
    expect(c).not.toMatch(/set\s+-[a-z]*x/);
    expect(c).not.toMatch(/\bxtrace\b/);
    expect(c).not.toMatch(/(echo|printf|cat|tee)[^\n]*\$\{?SUPABASE_DB_URL/);
    expect(c).not.toMatch(/\benv\b\s*$|\bprintenv\b/m);
    expect(c).not.toMatch(/pull_request/);
    expect(c).not.toMatch(/ACTIONS_(STEP|RUNNER)_DEBUG/);
  });

  it("push у репозиторій лише з перевіреного кроку після verify", () => {
    const order = ["Dump database", "Download storage files", "Verify backup", "Commit and push"].map((n) => wf.indexOf(`name: ${n}`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("немає жодних захардкоджених ключів/URL з паролем", () => {
    expect(wf).not.toMatch(/postgres(ql)?:\/\/[^\s$]+:[^\s$@]+@/);
    expect(wf).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}|sb_secret_|service_role/);
    for (const f of ["ops/dump.sh", "ops/fetch-storage.sh", "ops/verify.sh", "ops/lib.sh", "ops/restore-storage.mjs", "README.md"]) {
      expect(read(f), f).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}|sb_secret_[A-Za-z0-9]{10,}/);
    }
  });
});

describe("ops/backup: функціональні перевірки з заглушками (без БД)", { timeout: 30_000 }, () => {
  bashIt("fetch-storage.sh відкидає '../' у маніфесті й не викликає curl", () => {
    const bad = [
      "storage/../../etc/passwd.webp",
      "../etc/passwd.webp",
      "aaaa/../bbbb.webp",
      "aaaa/..%2f..%2fx.webp",
      "/abs/x.webp",
      "aaaa/b/c.webp",
      "aaaa/x.webp ; rm -rf ~",
      "AAAA/x.webp",
      "aaaa/x.php",
    ];
    for (const name of bad) {
      const d = copyOps();
      mkdirSync(join(d, "storage"), { recursive: true });
      mkdirSync(join(d, "stub"), { recursive: true });
      const curlLog = join(d, "curl.log");
      writeFileSync(join(d, "stub/curl"), `#!/usr/bin/env bash\necho "$@" >> curl.log\nexit 0\n`);
      chmodSync(join(d, "stub/curl"), 0o755);
      writeFileSync(join(d, "storage/manifest.csv"), `bucket_id,name,size\ncards,${name},10\n`);
      const r = sh(d, ["ops/fetch-storage.sh"], { SUPABASE_DB_URL: FAKE_URL, PATH: `${join(d, "stub")}:${process.env.PATH}` });
      expect(r.status, `${name}\n${r.stderr}`).toBe(1);
      expect(r.stderr, name).toContain("небезпечний");
      expect(existsSync(curlLog), name).toBe(false);
      expect(r.stdout + r.stderr, name).not.toContain("SuperSecretPw123");
    }
  });

  bashIt("fetch-storage.sh відкидає небезпечну назву bucket-а", () => {
    const d = copyOps();
    mkdirSync(join(d, "storage"), { recursive: true });
    writeFileSync(join(d, "storage/manifest.csv"), `bucket_id,name,size\n../cards,aaaa/x.webp,10\n`);
    const r = sh(d, ["ops/fetch-storage.sh"], { SUPABASE_DB_URL: FAKE_URL });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("небезпечний");
  });

  bashIt("fetch-storage.sh приймає коректний маніфест, качає лише відсутнє й звіряє суму", () => {
    const d = copyOps();
    mkdirSync(join(d, "storage/cards/aaaa"), { recursive: true });
    mkdirSync(join(d, "stub"), { recursive: true });
    writeFileSync(join(d, "storage/cards/aaaa/have.webp"), "12345"); // вже є, розмір збігається
    writeFileSync(join(d, "storage/cards/aaaa/stale.webp"), "zz"); // немає в маніфесті → видалити
    writeFileSync(join(d, "storage/manifest.csv"), `bucket_id,name,size\ncards,aaaa/have.webp,5\ncards,aaaa/new.webp,3\n`);
    writeFileSync(
      join(d, "stub/curl"),
      `#!/usr/bin/env bash\nout=""; url=""\nwhile [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift;; http*) url="$1";; esac; shift; done\necho "$url" >> "$(dirname "$0")/../curl.log"\nprintf 'abc' > "$out"\n`,
    );
    chmodSync(join(d, "stub/curl"), 0o755);
    const r = sh(d, ["ops/fetch-storage.sh"], { SUPABASE_DB_URL: FAKE_URL, PATH: `${join(d, "stub")}:${process.env.PATH}` });
    expect(r.status, r.stderr + r.stdout).toBe(0);
    const log = readFileSync(join(d, "curl.log"), "utf8").trim().split("\n");
    expect(log).toEqual([`https://${REF}.supabase.co/storage/v1/object/public/cards/aaaa/new.webp`]);
    expect(existsSync(join(d, "storage/cards/aaaa/new.webp"))).toBe(true);
    expect(existsSync(join(d, "storage/cards/aaaa/stale.webp"))).toBe(false);
    expect(r.stdout).toContain("збігається з маніфестом");
    expect(r.stdout + r.stderr).not.toContain("SuperSecretPw123");
  });

  bashIt("fetch-storage.sh падає, якщо розмір завантаженого не збігається з маніфестом", () => {
    const d = copyOps();
    mkdirSync(join(d, "storage"), { recursive: true });
    mkdirSync(join(d, "stub"), { recursive: true });
    writeFileSync(join(d, "storage/manifest.csv"), `bucket_id,name,size\ncards,aaaa/new.webp,99\n`);
    writeFileSync(join(d, "stub/curl"), `#!/usr/bin/env bash\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && out="$2"; shift; done\nprintf 'abc' > "$out"\n`);
    chmodSync(join(d, "stub/curl"), 0o755);
    const r = sh(d, ["ops/fetch-storage.sh"], { SUPABASE_DB_URL: FAKE_URL, PATH: `${join(d, "stub")}:${process.env.PATH}` });
    expect(r.status).not.toBe(0);
    expect(existsSync(join(d, "storage/cards/aaaa/new.webp"))).toBe(false);
  });

  bashIt("lib.sh project_ref: приймає pooler-URL, відхиляє прямий/кривий і не друкує пароль", () => {
    const run = (url: string) =>
      sh(ROOT, ["-c", "source ops/lib.sh; project_ref"], { SUPABASE_DB_URL: url });
    const ok = run(FAKE_URL);
    expect(ok.status).toBe(0);
    expect(ok.stdout).toBe(REF);
    for (const bad of [
      `postgresql://postgres:SuperSecretPw123@db.${REF}.supabase.co:5432/postgres`,
      "garbage",
      `postgresql://postgres.SHORT:SuperSecretPw123@h:5432/postgres`,
    ]) {
      const r = run(bad);
      expect(r.status, bad).not.toBe(0);
      expect(r.stdout + r.stderr, bad).not.toContain("SuperSecretPw123");
    }
  });

  bashIt("dump.sh: фактичні аргументи supabase виключають storage.objects і auth-сесії/токени; пароль не друкується", () => {
    const d = copyOps();
    mkdirSync(join(d, "stub"), { recursive: true });
    const stub = (name: string, body: string) => {
      writeFileSync(join(d, "stub", name), `#!/usr/bin/env bash\n${body}\n`);
      chmodSync(join(d, "stub", name), 0o755);
    };
    stub(
      "supabase",
      `if [ "$1" = "--version" ]; then echo 2.122.1; exit 0; fi
echo "$@" >> "${"$"}(dirname "$0")/../supabase.log"
while [ $# -gt 0 ]; do [ "$1" = "-f" ] && f="$2"; shift; done
[ -n "$f" ] && echo "-- stub" > "$f"; exit 0`,
    );
    stub(
      "psql",
      `while [ $# -gt 0 ]; do case "$1" in -o) o="$2"; shift;; -c) case "$2" in *server_version_num*) echo 150005;; *) echo "PostgreSQL 15";; esac; exit 0;; esac; shift; done
[ -n "$o" ] && echo "{}" > "$o"; exit 0`,
    );
    const r = sh(d, ["ops/dump.sh"], { SUPABASE_DB_URL: FAKE_URL, PATH: `${join(d, "stub")}:${process.env.PATH}` });
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(r.stdout + r.stderr).not.toContain("SuperSecretPw123");
    const calls = readFileSync(join(d, "supabase.log"), "utf8").trim().split("\n");
    const data = calls.find((c) => c.includes("--data-only"))!;
    expect(data).toBeDefined();
    const excluded = [...data.matchAll(/-x (\S+)/g)].map((m) => m[1]);
    for (const t of ["storage.objects", "auth.sessions", "auth.refresh_tokens", "auth.flow_state", "auth.one_time_tokens"]) {
      expect(excluded, t).toContain(t);
    }
    // схема й ролі не мають exclude та --data-only
    expect(calls.filter((c) => c.includes("--role-only"))).toHaveLength(1);
    expect(calls.filter((c) => !c.includes("--data-only") && !c.includes("--role-only"))).toHaveLength(1);
    // не виключено жодної потрібної таблиці
    expect(excluded).not.toContain("auth.users");
    expect(excluded.some((t) => t!.startsWith("public."))).toBe(false);
    expect(readFileSync(join(d, "supabase/config.toml"), "utf8")).toContain("major_version = 15");
    const info = JSON.parse(readFileSync(join(d, "meta/info.json"), "utf8"));
    expect(info.project_ref).toBe(REF);
    expect(JSON.stringify(info)).not.toContain("SuperSecretPw123");
  });

  const quoted = (schema: string, table: string) => `COPY "${schema}"."${table}" ("id") FROM stdin;`;
  const plain = (schema: string, table: string) => `COPY ${schema}.${table} (id) FROM stdin;`;
  const mkSnapshot = (opts: { fmt: typeof plain; extra?: string; counts?: number; cards?: number; manifestRows?: number; extras?: string }) => {
    const { fmt, extra = "", counts = 2, cards = 2, manifestRows = 2, extras = "CREATE POLICY p;\nCREATE TRIGGER t;\n" } = opts;
    const d = copyOps();
    for (const x of ["db", "storage", "meta"]) mkdirSync(join(d, x), { recursive: true });
    writeFileSync(join(d, "db/roles.sql"), "-- r\n");
    writeFileSync(join(d, "db/schema.sql"), "-- s\n");
    writeFileSync(join(d, "db/extras.sql"), extras);
    const rows = Array.from({ length: manifestRows }, (_, i) => `cards,aaaa/f${i}.webp,1`);
    writeFileSync(join(d, "storage/manifest.csv"), ["bucket_id,name,size", ...rows, ""].join("\n"));
    writeFileSync(join(d, "meta/info.json"), "{}\n");
    writeFileSync(join(d, "meta/counts.json"), `{\n  "cards": ${counts}\n}\n`);
    const copy = (s: string, t: string, n: number) => [fmt(s, t), ...Array.from({ length: n }, (_, i) => `r${i}`), "\\."];
    writeFileSync(
      join(d, "db/data.sql"),
      [
        ...copy("public", "profiles", 1),
        ...copy("public", "collection_items", 1),
        ...copy("auth", "users", 1),
        ...copy("storage", "buckets", 1),
        ...copy("public", "cards", cards),
        extra,
      ].join("\n"),
    );
    return d;
  };

  for (const [label, fmt] of [["без лапок", plain], ["з лапками (--quote-all-identifier)", quoted]] as const) {
    bashIt(`verify.sh (${label}): валідний знімок проходить; COPY auth.sessions/refresh_tokens/storage.objects → exit 1`, () => {
      expect(sh(mkSnapshot({ fmt }), ["ops/verify.sh"]).status).toBe(0);
      for (const t of ["auth.sessions", "auth.refresh_tokens", "storage.objects"]) {
        const [sc, tb] = t.split(".") as [string, string];
        const r = sh(mkSnapshot({ fmt, extra: `${fmt(sc, tb)}\nx\n\\.` }), ["ops/verify.sh"]);
        expect(r.status, t).toBe(1);
        expect(r.stderr, t).toContain(t);
      }
    });
  }

  bashIt("verify.sh: відсутній COPY у форматі з лапками теж ловиться (позитивна перевірка)", () => {
    const d = mkSnapshot({ fmt: quoted });
    writeFileSync(join(d, "db/data.sql"), [quoted("public", "profiles"), "\\."].join("\n"));
    const r = sh(d, ["ops/verify.sh"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("COPY public.cards");
  });

  bashIt("verify.sh: допуск розбіжності карток — counts не менше за дамп і не більше ніж на 20; 0 карток і мало файлів → exit 1", () => {
    expect(sh(mkSnapshot({ fmt: plain, counts: 3, cards: 2, manifestRows: 3 }), ["ops/verify.sh"]).status).toBe(0);
    expect(sh(mkSnapshot({ fmt: plain, counts: 22, cards: 2, manifestRows: 22 }), ["ops/verify.sh"]).status).toBe(0);
    const far = sh(mkSnapshot({ fmt: plain, counts: 23, cards: 2, manifestRows: 23 }), ["ops/verify.sh"]);
    expect(far.status).toBe(1);
    expect(far.stderr).toContain("карток");
    expect(sh(mkSnapshot({ fmt: plain, counts: 1, cards: 2, manifestRows: 2 }), ["ops/verify.sh"]).status).toBe(1);
    const zero = sh(mkSnapshot({ fmt: plain, counts: 0, cards: 0, manifestRows: 0 }), ["ops/verify.sh"]);
    expect(zero.status).toBe(1);
    expect(zero.stderr).toContain("0 карток");
    const fewFiles = sh(mkSnapshot({ fmt: plain, counts: 2, cards: 2, manifestRows: 1 }), ["ops/verify.sh"]);
    expect(fewFiles.status).toBe(1);
    expect(fewFiles.stderr).toContain("storage/manifest.csv");
  });

  bashIt("verify.sh: extras у верхньому регістрі (pg_get_triggerdef) приймається, без політик/тригера — ні", () => {
    expect(sh(mkSnapshot({ fmt: plain, extras: "CREATE POLICY p;\nCREATE TRIGGER t;" }), ["ops/verify.sh"]).status).toBe(0);
    expect(sh(mkSnapshot({ fmt: plain, extras: "CREATE POLICY p;" }), ["ops/verify.sh"]).status).toBe(1);
    expect(sh(mkSnapshot({ fmt: plain, extras: "CREATE TRIGGER t;" }), ["ops/verify.sh"]).status).toBe(1);
  });
});

describe("ops/backup: fetch-storage.sh — захисні механізми", { timeout: 30_000 }, () => {
  const setup = (manifest: string, files: Record<string, string> = {}) => {
    const d = copyOps();
    mkdirSync(join(d, "storage"), { recursive: true });
    mkdirSync(join(d, "stub"), { recursive: true });
    writeFileSync(join(d, "storage/manifest.csv"), manifest);
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(join(d, "storage", name.split("/").slice(0, -1).join("/")), { recursive: true });
      writeFileSync(join(d, "storage", name), content);
    }
    writeFileSync(
      join(d, "stub/curl"),
      `#!/usr/bin/env bash\nout=""; url=""\nwhile [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift;; http*) url="$1";; esac; shift; done\ncase "$url" in *fail*) exit 22;; esac\nprintf 'abc' > "$out"\n`,
    );
    chmodSync(join(d, "stub/curl"), 0o755);
    return d;
  };
  const run = (d: string, env: Record<string, string> = {}) =>
    sh(d, ["ops/fetch-storage.sh"], { SUPABASE_DB_URL: FAKE_URL, PATH: `${join(d, "stub")}:${process.env.PATH}`, ...env });

  bashIt("порожній маніфест (лише заголовок) при непорожньому storage/ → відмова, файли цілі", () => {
    const d = setup("bucket_id,name,size\n", { "cards/aaaa/a.webp": "abc" });
    const r = run(d);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Відмова");
    expect(existsSync(join(d, "storage/cards/aaaa/a.webp"))).toBe(true);
  });

  bashIt("масове видалення (>20% і >5) блокується; ALLOW_MASS_DELETE=1 дозволяє", () => {
    const files: Record<string, string> = { "cards/aaaa/keep.webp": "abc" };
    let manifest = "bucket_id,name,size\ncards,aaaa/keep.webp,3\n";
    for (let i = 0; i < 6; i++) files[`cards/aaaa/old${i}.webp`] = "zz";
    const d = setup(manifest, files);
    const blocked = run(d);
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain("ALLOW_MASS_DELETE=1");
    expect(existsSync(join(d, "storage/cards/aaaa/old0.webp"))).toBe(true);
    const ok = run(d, { ALLOW_MASS_DELETE: "1" });
    expect(ok.status, ok.stderr).toBe(0);
    expect(existsSync(join(d, "storage/cards/aaaa/old0.webp"))).toBe(false);
    manifest = "";
  });

  bashIt("службовий .emptyFolderPlaceholder пропускається з попередженням, не ламає звірку", () => {
    const d = setup(
      "bucket_id,name,size\ncards,aaaa/.emptyFolderPlaceholder,0\ncards,.emptyFolderPlaceholder,0\ncards,aaaa/a.webp,3\n",
    );
    const r = run(d);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain("службовий");
    expect(existsSync(join(d, "storage/cards/aaaa/a.webp"))).toBe(true);
    expect(existsSync(join(d, "storage/cards/aaaa/.emptyFolderPlaceholder"))).toBe(false);
  });

  bashIt("розширення без урахування регістру (.JPG, .avif, .jpeg), а '..' і велика літера в імені папки — відмова", () => {
    const d = setup("bucket_id,name,size\ncards,aaaa/a.JPG,3\ncards,aaaa/b.avif,3\ncards,aaaa/c.jpeg,3\ncards,aaaa/d.GIF,3\n");
    expect(run(d).status).toBe(0);
    const bad = setup("bucket_id,name,size\ncards,AAAA/a.webp,3\n");
    expect(run(bad).status).toBe(1);
    const dots = setup("bucket_id,name,size\ncards,../a.JPG,3\n");
    expect(run(dots).status).toBe(1);
    const other = setup("bucket_id,name,size\ncards,aaaa/readme.txt,3\n");
    expect(run(other).status).toBe(1);
  });

  bashIt("список невдалих файлів збирається повністю, exit 1", () => {
    const d = setup("bucket_id,name,size\ncards,aaaa/fail1.webp,3\ncards,aaaa/ok.webp,3\ncards,aaaa/fail2.webp,3\n");
    const r = run(d);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Не вдалося завантажити 2 файлів");
    expect(r.stderr).toContain("cards/aaaa/fail1.webp");
    expect(r.stderr).toContain("cards/aaaa/fail2.webp");
  });
});
