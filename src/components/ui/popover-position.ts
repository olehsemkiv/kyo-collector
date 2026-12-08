export type Rect = { top: number; bottom: number; left: number; right: number; width: number };
export type Placement = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  /** Відстань від нижнього краю вікна до нижнього краю панелі (для side="top": панель росте вгору). */
  bottom: number;
  side: "bottom" | "top";
};

const MARGIN = 8;
const GAP = 4;

/**
 * Позиція поповера (`position: fixed`) відносно тригера. Відкривається вниз; вгору, лише якщо
 * знизу бракує місця, а вгорі його більше. Притискається до країв вікна з відступом 8px.
 * `align` — до якого краю тригера вирівняна панель (типово лівий).
 * `panelHeight` — природна висота панелі; `maxHeight` ніколи не перевищує доступне місце.
 */
export function placePopover(
  trigger: Rect,
  viewport: { width: number; height: number },
  panelHeight: number,
  minWidth: number,
  align: "start" | "end" = "start",
): Placement {
  const maxWidth = Math.max(0, viewport.width - 2 * MARGIN);
  const width = Math.min(Math.max(trigger.width, minWidth), maxWidth);
  // `end`: правий край панелі збігається з правим краєм тригера (кнопка «+» у правому куті плитки).
  const desiredLeft = align === "end" ? trigger.right - width : trigger.left;
  const left = Math.min(Math.max(desiredLeft, MARGIN), Math.max(MARGIN, viewport.width - MARGIN - width));

  const below = Math.max(0, viewport.height - trigger.bottom - GAP - MARGIN);
  const above = Math.max(0, trigger.top - GAP - MARGIN);
  const side = panelHeight <= below || below >= above ? "bottom" : "top";
  const maxHeight = side === "bottom" ? below : above;
  const height = Math.min(panelHeight, maxHeight);
  const top = side === "bottom" ? trigger.bottom + GAP : trigger.top - GAP - height;
  const bottom = viewport.height - (trigger.top - GAP);
  return { top, left, width, maxHeight, bottom, side };
}
