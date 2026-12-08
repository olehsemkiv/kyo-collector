import { Check, Heart, Truck, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { PhotoBadge } from "@/components/ui/photo-badge";
import { STATUS_LABELS, type CollectionStatus } from "@/lib/collection/status";

const TONES: Record<CollectionStatus, BadgeTone> = {
  have: "have",
  shipping: "shipping",
  wishlist: "wishlist",
};

/** Іконки статусів (бейджі, меню «+»). */
export const STATUS_ICONS: Record<CollectionStatus, LucideIcon> = {
  have: Check,
  shipping: Truck,
  wishlist: Heart,
};

/** Колір іконки/тексту статусу на поверхні (`-ink`, контраст перевірено). */
export const STATUS_INK: Record<CollectionStatus, string> = {
  have: "text-have-ink",
  shipping: "text-shipping-ink",
  wishlist: "text-wishlist-ink",
};

/** На плитках «В наявності» не показуємо (шум); `always` — для сторінки картки. */
export function StatusBadge({
  status,
  always = false,
  className = "",
}: {
  status: CollectionStatus | null | undefined;
  always?: boolean;
  className?: string;
}) {
  if (!status || (status === "have" && !always)) return null;
  return (
    <Badge tone={TONES[status]} icon={STATUS_ICONS[status]} className={className}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** Бейдж статусу на фото плитки (позицію задає батько). Потребує предка з `@container` (плитка). */
export function StatusPhotoBadge({
  status,
  label,
  className,
}: {
  status: CollectionStatus;
  /** Свій підпис (каталог: «У колекції» для have). */
  label?: string;
  className?: string;
}) {
  return (
    <PhotoBadge tone={status} icon={STATUS_ICONS[status]} className={className}>
      {/* Вузька плитка (< 9.5rem): лише іконка, щоб не налазити на зірочку вітрини; текст лишається для скрінрідера. */}
      <span className="sr-only @[9.5rem]:not-sr-only">{label ?? STATUS_LABELS[status]}</span>
    </PhotoBadge>
  );
}
