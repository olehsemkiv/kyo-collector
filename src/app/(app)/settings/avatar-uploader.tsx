"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import imageCompression from "browser-image-compression";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/avatar";
import type { Profile } from "@/lib/types/profile";
import {
  AVATAR_BUCKET,
  AVATAR_COMPRESSION_OPTIONS,
  avatarObjectPath,
  storagePathFromPublicUrl,
} from "@/lib/profile/avatar";
import { updateAvatarUrl } from "./actions";

const MAX_INPUT_BYTES = 10 * 1024 * 1024;

export function AvatarUploader({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Оберіть файл-зображення.");
      input.value = "";
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setError("Файл завеликий (максимум 10 МБ).");
      input.value = "";
      return;
    }
    setBusy(true);
    try {
      const blob = await imageCompression(file, AVATAR_COMPRESSION_OPTIONS);
      const supabase = createClient();
      const path = avatarObjectPath(profile.id, Date.now());

      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, blob, { contentType: "image/webp", upsert: false });
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
      const result = await updateAvatarUrl(data.publicUrl);
      if (!result.ok) {
        await supabase.storage.from(AVATAR_BUCKET).remove([path]);
        throw new Error(result.message);
      }

      const oldPath = storagePathFromPublicUrl(profile.avatar_url);
      if (oldPath && oldPath.startsWith(`${profile.id}/`)) {
        await supabase.storage.from(AVATAR_BUCKET).remove([oldPath]);
      }
      router.refresh();
    } catch {
      setError("Не вдалося завантажити аватар. Спробуйте інше фото.");
    } finally {
      setBusy(false);
      input.value = "";
    }
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar url={profile.avatar_url} name={profile.display_name} size={72} />
      <div className="space-y-1">
        <label className="inline-block cursor-pointer rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
          {busy ? "Завантаження…" : "Змінити аватар"}
          <input
            type="file"
            accept="image/*"
            onChange={onChange}
            disabled={busy}
            className="sr-only"
          />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </div>
  );
}
