import { STATUS_LABELS, type CollectionStatus } from "@/lib/collection/status";

const STYLES: Record<CollectionStatus, string> = {
  have: "bg-emerald-100 text-emerald-800",
  shipping: "bg-amber-100 text-amber-900",
  wishlist: "bg-violet-100 text-violet-800",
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
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STYLES[status]} ${className}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
