#!/usr/bin/env node
// Завантажує фото зі storage/ у НОВИЙ проєкт Supabase (docs/restore.md, крок про Storage).
//
//   npm install            (у папці ops/)
//   SUPABASE_URL=https://<новий-ref>.supabase.co SUPABASE_SECRET_KEY=sb_secret_... node ops/restore-storage.mjs
//
// Секретний ключ вводьте лише у своєму терміналі й видаліть після відновлення. Скрипт відмовиться
// працювати з проєктом, з якого зроблено бекап (захист від випадкового перезапису), якщо не вказано
// --allow-same-project.
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BUCKET_RE = /^[a-z0-9_-]+$/;
// Розширення без урахування регістру; решта шляху строго у нижньому регістрі.
const NAME_RE = /^[0-9a-f-]+\/[0-9a-z.-]+\.(jpe?g|png|webp|gif|avif)$/;
const PLACEHOLDER = ".emptyFolderPlaceholder";
const MIME = { ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".avif": "image/avif" };

function nameOk(name) {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return false;
  return NAME_RE.test(name.slice(0, dot) + name.slice(dot).toLowerCase());
}
const CONCURRENCY = 4;

const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Задайте SUPABASE_URL і SUPABASE_SECRET_KEY (секретний ключ НОВОГО проєкту).");
  process.exit(1);
}

const info = JSON.parse(await readFile(join(ROOT, "meta", "info.json"), "utf8"));
if (info.project_ref && url.includes(info.project_ref) && !process.argv.includes("--allow-same-project")) {
  console.error(`SUPABASE_URL вказує на проєкт ${info.project_ref}, з якого зроблено бекап. Відмова.`);
  process.exit(1);
}

const manifest = (await readFile(join(ROOT, "storage", "manifest.csv"), "utf8")).split(/\r?\n/).filter(Boolean).slice(1);
const rows = [];
for (const line of manifest) {
  const [bucket, name, size] = line.split(",");
  if (BUCKET_RE.test(bucket) && (name === PLACEHOLDER || name?.endsWith(`/${PLACEHOLDER}`))) {
    console.warn(`Пропущено службовий об'єкт: ${bucket}/${name}`);
    continue;
  }
  if (!BUCKET_RE.test(bucket) || !nameOk(name ?? "") || !/^\d+$/.test(size ?? "")) {
    throw new Error(`Незрозумілий рядок маніфесту: ${line.slice(0, 80)}`);
  }
  rows.push({ bucket, name, size: Number(size) });
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const failed = [];
let done = 0;
let next = 0;

async function upload({ bucket, name }) {
  const data = await readFile(join(ROOT, "storage", bucket, name));
  const { error } = await supabase.storage.from(bucket).upload(name, data, {
    upsert: true,
    contentType: MIME[extname(name).toLowerCase()] ?? "application/octet-stream",
    cacheControl: bucket === "avatars" ? "3600" : "31536000",
  });
  if (error) throw new Error(error.message);
}

async function worker() {
  while (next < rows.length) {
    const row = rows[next++];
    try {
      await upload(row);
    } catch (e) {
      failed.push(`${row.bucket}/${row.name}: ${e.message}`);
    }
    done += 1;
    if (done % 25 === 0 || done === rows.length) console.log(`Завантажено ${done} з ${rows.length}`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// Звірка: публічний URL має віддати файл потрібного розміру.
const mismatched = [];
for (const { bucket, name, size } of rows) {
  const res = await fetch(`${url}/storage/v1/object/public/${bucket}/${name}`, { method: "HEAD" });
  const len = Number(res.headers.get("content-length"));
  if (!res.ok || len !== size) mismatched.push(`${bucket}/${name}`);
}

console.log(`Файлів у маніфесті: ${rows.length}, помилок завантаження: ${failed.length}, не збіглося при звірці: ${mismatched.length}`);
for (const f of failed) console.error(f);
for (const f of mismatched) console.error(`розбіжність: ${f}`);
process.exit(failed.length || mismatched.length ? 1 : 0);
