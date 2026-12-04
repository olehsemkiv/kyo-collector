import Image from "next/image";
import { cn } from "@/components/ui/cn";
import { initialLetter } from "@/lib/initial-letter";
import { catalogPublicUrl, isCatalogPath } from "@/lib/catalog/images";

/**
 * Квадратна мініатюра обкладинки/фото з каталогу. Розмір рамки задає батько (className).
 * Без шляху або без env показує плейсхолдер з першою літерою назви.
 */
export function CatalogImage({
  path,
  alt,
  sizes,
  className = "size-10",
  fallbackLabel,
  fallbackTextClassName = "text-sm",
}: {
  path: string | null;
  alt: string;
  sizes: string;
  className?: string;
  /** Для літери заглушки, коли `alt=""` (декоративне зображення). */
  fallbackLabel?: string;
  /** Клас розміру тексту літери-заглушки (для малих рамок). */
  fallbackTextClassName?: string;
}) {
  const frame = cn("relative aspect-square shrink-0 overflow-hidden rounded-photo bg-surface-2", className);
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !supabaseUrl || !isCatalogPath(path)) {
    const decorative = alt === "";
    const letter = initialLetter(decorative ? (fallbackLabel ?? "") : alt);
    return (
      <div
        className={cn(frame, "flex items-center justify-center font-medium text-subtle", fallbackTextClassName)}
        {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": alt })}
      >
        {letter}
      </div>
    );
  }
  return (
    <div className={frame}>
      {/* unoptimized: зображення вже стиснуте в браузері, не витрачаємо ліміт оптимізації Vercel */}
      <Image
        src={catalogPublicUrl(supabaseUrl, path)}
        alt={alt}
        fill
        unoptimized
        sizes={sizes}
        className="object-cover"
      />
    </div>
  );
}
