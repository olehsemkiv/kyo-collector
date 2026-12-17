#!/usr/bin/env node
// Підганяє КОПІЮ db/data.sql під версію службових схем (auth, storage) нового проєкту Supabase.
// Нова версія Supabase може мати інші колонки/таблиці в auth і storage, ніж проєкт, з якого зроблено бекап,
// а частина службових таблиць закрита навіть для postgres. Тому зі службових схем відновлюємо лише таблиці
// з нашими даними (KEEP); решта блоків прибирається (якщо в такому блоці є рядки — попередження «УВАГА»).
// У таблицях із KEEP колонки, яких у новій БД немає, прибираються разом зі значеннями. Схема public не змінюється.
//
//   node ops/prepare-data.mjs <data.sql> <columns.json> <out.sql>
// columns.json: {"auth.users": ["id", ...], ...} — колонки нової БД (див. RESTORE.md, крок 5).
import { readFileSync, writeFileSync } from "node:fs";

const [src, colsPath, out] = process.argv.slice(2);
if (!src || !colsPath || !out) {
  console.error("Використання: node ops/prepare-data.mjs <data.sql> <columns.json> <out.sql>");
  process.exit(1);
}
const target = JSON.parse(readFileSync(colsPath, "utf8"));
const SERVICE = new Set(["auth", "storage"]);
const KEEP = new Set(["auth.users", "auth.identities", "storage.buckets"]);
const COPY_RE = /^COPY "?([a-z_]+)"?\."?([a-z_0-9]+)"? \((.*)\) FROM stdin;$/;

const lines = readFileSync(src, "utf8").split("\n");
const result = [];
const warnings = [];
let i = 0;
while (i < lines.length) {
  const m = COPY_RE.exec(lines[i]);
  if (!m || !SERVICE.has(m[1])) {
    result.push(lines[i++]);
    continue;
  }
  const [, schema, table, colList] = m;
  const key = `${schema}.${table}`;
  const cols = colList.split(", ").map((c) => c.replace(/^"|"$/g, ""));
  const rows = [];
  let j = i + 1;
  while (j < lines.length && lines[j] !== "\\.") rows.push(lines[j++]);
  if (j >= lines.length) throw new Error(`Блок COPY ${key} без кінця`);
  i = j + 1;

  if (!KEEP.has(key)) {
    if (rows.length) warnings.push(`УВАГА: службова таблиця ${key} має рядків: ${rows.length}, але не відновлюється`);
    continue;
  }
  const have = target[key];
  if (!have) {
    if (rows.length) warnings.push(`УВАГА: таблиці ${key} немає в новій БД, пропущено рядків: ${rows.length}`);
    else console.log(`пропущено порожню ${key} (немає в новій БД)`);
    continue;
  }
  const keep = cols.map((c, k) => (have.includes(c) ? k : -1)).filter((k) => k >= 0);
  const dropped = cols.filter((c) => !have.includes(c));
  if (dropped.length) console.log(`${key}: прибрано колонки ${dropped.join(", ")}`);
  result.push(`COPY "${schema}"."${table}" (${keep.map((k) => `"${cols[k]}"`).join(", ")}) FROM stdin;`);
  for (const r of rows) {
    const v = r.split("\t");
    if (v.length !== cols.length) throw new Error(`${key}: рядок має ${v.length} значень замість ${cols.length}`);
    result.push(keep.map((k) => v[k]).join("\t"));
  }
  result.push("\\.");
}
writeFileSync(out, result.join("\n"));
for (const w of warnings) console.warn(w);
console.log(`Готово: ${out}`);
