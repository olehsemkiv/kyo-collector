// Одноразовий бекфіл albums.cover_color для наявних обкладинок (етап 23e).
//
// Вхід — JSON з SQL Editor (лише альбоми з обкладинкою без кольору):
//   select json_agg(json_build_object('id', id, 'cover_path', cover_path))
//     from public.albums where cover_path is not null and cover_color is null;
// Запуск (Node >= 23.6, без залежностей і без ключів — читає лише публічний bucket `catalog`):
//   node scripts/backfill-album-colors.ts albums.json > backfill.sql
// У stdout — один SQL-блок `update public.albums ...`, який вставляється в SQL Editor.
// Та сама чиста функція `dominantColor`, що й у браузері при завантаженні обкладинки.
import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Node не знає alias `@/` і імпортів без розширення: коротка підміна лише для цього скрипта.
type Resolve = (specifier: string, context: unknown) => unknown;
const { registerHooks } = nodeModule as unknown as {
  registerHooks(hooks: { resolve(specifier: string, context: unknown, next: Resolve): unknown }): void;
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(join(root, "src", `${specifier.slice(2)}.ts`)).href, context);
    }
    return nextResolve(specifier, context);
  },
});

// Шлях збирається з рядка: сам скрипт — це Node-інструмент поза збіркою Next і не перевіряється як модуль з .ts-імпортами.
const load = (rel: string): Promise<unknown> => import(pathToFileURL(join(root, rel)).href);
const { dominantColor, sanitizeCoverColor } = (await load("src/lib/catalog/cover-color.ts")) as {
  dominantColor(rgba: ArrayLike<number>): string | null;
  sanitizeCoverColor(color: unknown): string | null;
};
const { catalogPublicUrl } = (await load("src/lib/catalog/images.ts")) as {
  catalogPublicUrl(supabaseUrl: string, path: string): string;
};

const SIZE = 48;

function supabaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (fromEnv) return fromEnv;
  try {
    const env = readFileSync(join(root, ".env.local"), "utf8");
    const m = /^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m.exec(env);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    // немає .env.local
  }
  throw new Error("Задайте NEXT_PUBLIC_SUPABASE_URL (змінна середовища або .env.local)");
}

type Row = { id: string; cover_path: string };

async function colorOf(url: string): Promise<string | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const { data } = await sharp(buf)
    .resize(SIZE, SIZE, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return sanitizeCoverColor(dominantColor(data));
}

const file = process.argv[2];
if (!file) {
  console.error("Використання: node scripts/backfill-album-colors.ts albums.json > backfill.sql");
  process.exit(1);
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const rows = (JSON.parse(readFileSync(file, "utf8")) as Row[] | null) ?? [];
const base = supabaseUrl();
const values: string[] = [];
for (const r of rows) {
  if (!UUID.test(r.id)) {
    console.error(`пропуск: некоректний id ${r.id}`);
    continue;
  }
  try {
    const color = await colorOf(catalogPublicUrl(base, r.cover_path));
    if (color) values.push(`  ('${r.id}', '${color}')`);
    else console.error(`без кольору (сіра/порожня): ${r.id}`);
  } catch (e) {
    console.error(`помилка ${r.id}: ${(e as Error).message}`);
  }
}

if (values.length === 0) {
  console.error("Нічого оновлювати.");
} else {
  console.log(
    [
      "-- Бекфіл albums.cover_color (етап 23e), згенеровано scripts/backfill-album-colors.ts",
      "update public.albums set cover_color = v.c",
      "from (values",
      values.join(",\n"),
      ") as v(id, c)",
      "where albums.id = v.id::uuid and albums.cover_color is null;",
    ].join("\n"),
  );
  console.error(`Готово: ${values.length} з ${rows.length}`);
}
