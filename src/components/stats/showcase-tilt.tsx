"use client";

import { useEffect, useRef } from "react";
import { attachShowcaseTilt } from "@/lib/collection/showcase-tilt";

/**
 * Обгортка списків карток вітрини з рухом за курсором (прогресивне покращення).
 * Без React-стану: логіка в `attachShowcaseTilt` (один делегований pointermove, rAF).
 * Діє лише для миші (hover: hover, pointer: fine) і без prefers-reduced-motion: reduce.
 * Без JS (або на тачі) лишається чистий CSS-варіант.
 */
export function ShowcaseTilt({
  children,
  ...rest
}: Omit<React.ComponentProps<"div">, "ref">) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachShowcaseTilt(el, window);
  }, []);
  return (
    <div ref={ref} {...rest}>
      {children}
    </div>
  );
}
