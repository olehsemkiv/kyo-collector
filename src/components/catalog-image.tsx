import Image from "next/image";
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
}: {
  path: string | null;
  alt: string;
  sizes: string;
  className?: string;
}) {
  const frame = `relative aspect-square shrink-0 overflow-hidden rounded-photo bg-surface-2 ${className}`;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !supabaseUrl || !isCatalogPath(path)) {
    const letter = Array.from(alt.trim())[0]?.toUpperCase() ?? "?";
    return (
      <div
        className={`${frame} flex items-center justify-center text-sm font-medium text-subtle`}
        role="img"
        aria-label={alt}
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
