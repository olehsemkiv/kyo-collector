import Image from "next/image";
import { cn } from "@/components/ui/cn";
import { avatarSrcForSize, isRenderableAvatarUrl } from "@/lib/profile/avatar";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => Array.from(p)[0] ?? "").join("").toUpperCase() || "?";
}

/** Розмір рамки портрета: телефон 132×184, планшет 160×224, десктоп 200×280. */
export const PORTRAIT_FRAME = "aspect-[5/7] w-33 md:w-40 xl:w-50";

/**
 * Портрет-аватар у банері профілю: прямокутник 5:7. Фото (Google підміняємо на `=s640-c`)
 * вантажиться одразу (`eager`: це найбільший елемент першого екрана). Без фото — ініціали на фірмовому градієнті.
 */
export function ProfilePortrait({ url, name }: { url: string | null; name: string }) {
  const frame = cn(
    "relative shrink-0 overflow-hidden rounded-tile ring-1 ring-hero-line",
    PORTRAIT_FRAME,
  );
  if (!url || !isRenderableAvatarUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    return (
      <div
        className={cn(
          frame,
          "flex items-center justify-center bg-linear-to-br from-accent to-accent-2 font-display text-5xl font-bold text-on-accent xl:text-6xl",
        )}
        aria-hidden="true"
      >
        {initials(name)}
      </div>
    );
  }
  return (
    <div className={frame}>
      <Image
        src={avatarSrcForSize(url, 640)}
        alt={name}
        fill
        loading="eager"
        sizes="(min-width:1280px) 200px, (min-width:768px) 160px, 132px"
        className="object-cover"
      />
    </div>
  );
}
