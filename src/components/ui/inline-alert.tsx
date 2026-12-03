import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "./cn";

const tones: Record<"danger" | "warning" | "info" | "success", { box: string; icon: LucideIcon }> = {
  danger: { box: "border-danger/40 bg-danger-soft text-danger-ink", icon: CircleAlert },
  warning: { box: "border-warning/40 bg-warning-soft text-warning-ink", icon: TriangleAlert },
  success: { box: "border-have/40 bg-have-soft text-have-ink", icon: CircleCheck },
  info: { box: "border-line bg-surface-2 text-fg", icon: Info },
};

/** Повідомлення в потоці сторінки. Для tone="danger" role="alert", для "success" role="status" за замовчуванням. */
export function InlineAlert({
  tone = "info",
  role = tone === "danger" ? "alert" : tone === "success" ? "status" : undefined,
  className,
  children,
}: {
  tone?: keyof typeof tones;
  role?: "alert" | "status";
  className?: string;
  children: React.ReactNode;
}) {
  const { box, icon: Icon } = tones[tone];
  return (
    <div
      role={role}
      className={cn("flex items-start gap-2.5 rounded-tile border px-3.5 py-3 text-sm", box, className)}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
