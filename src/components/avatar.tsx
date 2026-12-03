import Image from "next/image";
import { isRenderableAvatarUrl } from "@/lib/profile/avatar";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => Array.from(p)[0] ?? "");
  return letters.join("").toUpperCase() || "?";
}

export function Avatar({
  url,
  name,
  size = 32,
  alt,
}: {
  url: string | null;
  name: string;
  size?: number;
  alt?: string;
}) {
  const style = { width: size, height: size };
  if (!url || !isRenderableAvatarUrl(url, process.env.NEXT_PUBLIC_SUPABASE_URL)) {
    return (
      <span
        style={{ ...style, fontSize: Math.max(10, size / 2.5) }}
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-surface-2 font-medium text-muted ring-1 ring-line ring-inset"
        aria-hidden="true"
      >
        {initials(name)}
      </span>
    );
  }
  return (
    <Image
      src={url}
      alt={alt ?? name}
      width={size}
      height={size}
      style={style}
      className="shrink-0 rounded-full object-cover"
    />
  );
}
