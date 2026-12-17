-- Маніфест файлів Storage: за ним fetch-storage.sh качає фото, а restore-storage.mjs відновлює.
-- \copy має бути в один рядок.
\copy (select bucket_id, name, (metadata->>'size')::bigint as size, metadata->>'mimetype' as mimetype, created_at from storage.objects order by bucket_id, name) to 'storage/manifest.csv' with (format csv, header true)
