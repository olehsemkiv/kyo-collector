import Image from "next/image";
import { cardPublicUrl } from "@/lib/cards/storage";

const FRAME = "relative aspect-[55/85] overflow-hidden rounded-photo bg-surface-2";
const PATH_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$/;

export function CardImage({
  path,
  alt,
  sizes,
  fit = "cover",
  priority = false,
}: {
  path: string;
  alt: string;
  sizes: string;
  fit?: "cover" | "contain";
  priority?: boolean;
}) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || !PATH_RE.test(path)) {
    return (
      <div
        className={`${FRAME} flex items-center justify-center text-xs text-subtle`}
        role="img"
        aria-label={alt}
      >
        Немає фото
      </div>
    );
  }
  return (
    <div className={FRAME}>
      {/* unoptimized: фото вже стиснуте в браузері, не витрачаємо ліміт оптимізації Vercel */}
      <Image
        src={cardPublicUrl(supabaseUrl, path)}
        alt={alt}
        fill
        unoptimized
        sizes={sizes}
        priority={priority}
        className={fit === "cover" ? "object-cover" : "object-contain"}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-photo ring-1 ring-inset ring-line"
      />
    </div>
  );
}
