/** Частка (0..1) позиції вказівника в прямокутнику; затиснута, нульовий розмір -> центр (0.5). */
export function pointerFraction(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  const f = (v: number, start: number, size: number) =>
    size > 0 ? Math.min(1, Math.max(0, (v - start) / size)) : 0.5;
  return {
    x: f(clientX, rect.left, rect.width),
    y: f(clientY, rect.top, rect.height),
  };
}

/** Рух за курсором лише для миші, коли hover/fine-вказівник доступні й немає reduced motion. */
export function shouldTilt(
  pointerType: string,
  pointerOk: boolean,
  motionOk: boolean,
): boolean {
  return pointerType === "mouse" && pointerOk && motionOk;
}

/** Мінімум Window, який потрібен прив'язці (спрощує тестування без DOM). */
export interface TiltWindow {
  matchMedia(query: string): {
    matches: boolean;
    addEventListener(type: "change", cb: () => void): void;
    removeEventListener(type: "change", cb: () => void): void;
  };
  addEventListener(
    type: "scroll",
    cb: () => void,
    opts: AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: "scroll",
    cb: () => void,
    opts: EventListenerOptions,
  ): void;
  requestAnimationFrame(cb: () => void): number;
  cancelAnimationFrame(id: number): void;
}

/**
 * Прив'язує рух за курсором до контейнера з <li>-картками: делегований pointermove, запис --px/--py
 * у кадрі через rAF, `data-tilt` на активному <li>. Повертає функцію зняття всіх слухачів.
 * Розмір <li> (статичного, не піднятого) читаємо лише при вході курсора.
 */
export function attachShowcaseTilt(
  root: HTMLElement,
  win: TiltWindow,
): () => void {
  const pointerMq = win.matchMedia("(hover: hover) and (pointer: fine)");
  const motionMq = win.matchMedia("(prefers-reduced-motion: no-preference)");

  let active: HTMLElement | null = null;
  let rect: DOMRect | null = null;
  let frame = 0;
  let px = 0.5;
  let py = 0.5;

  const paint = () => {
    frame = 0;
    if (!active) return;
    active.style.setProperty("--px", px.toFixed(3));
    active.style.setProperty("--py", py.toFixed(3));
  };

  const reset = () => {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    if (active) {
      active.removeAttribute("data-tilt");
      active.style.removeProperty("--px");
      active.style.removeProperty("--py");
    }
    active = null;
    rect = null;
  };

  const onMove = (e: PointerEvent) => {
    if (!shouldTilt(e.pointerType, pointerMq.matches, motionMq.matches)) {
      reset();
      return;
    }
    const li = (e.target as Element | null)?.closest(
      "li",
    ) as HTMLElement | null;
    if (!li || !root.contains(li)) {
      reset();
      return;
    }
    if (li !== active) {
      reset();
      active = li;
      rect = li.getBoundingClientRect();
      li.setAttribute("data-tilt", "");
    }
    if (!rect) return;
    ({ x: px, y: py } = pointerFraction(e.clientX, e.clientY, rect));
    if (!frame) frame = win.requestAnimationFrame(paint);
  };

  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", reset);
  root.addEventListener("pointercancel", reset);
  // Кеш прямокутника застаріває при прокрутці (стрічка на вузьких екранах, сторінка).
  win.addEventListener("scroll", reset, { passive: true, capture: true });
  pointerMq.addEventListener("change", reset);
  motionMq.addEventListener("change", reset);
  return () => {
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerleave", reset);
    root.removeEventListener("pointercancel", reset);
    win.removeEventListener("scroll", reset, { capture: true });
    pointerMq.removeEventListener("change", reset);
    motionMq.removeEventListener("change", reset);
    reset();
  };
}
