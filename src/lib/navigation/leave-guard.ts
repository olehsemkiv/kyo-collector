// Чиста логіка гарда незбережених змін (без DOM-глобалів — тестується у Vitest `node`).

export type ClickInfo = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
};

export type AnchorInfo = { href: string; target: string; download: boolean };

export type LocationInfo = { origin: string; pathname: string; search: string };

/**
 * Клік по `<a>`: повертає внутрішній шлях (`pathname+search+hash`), який треба перехопити,
 * або `null`, якщо клік пропускаємо (нова вкладка, інший origin, той самий URL з якорем тощо).
 */
export function interceptHref(click: ClickInfo, anchor: AnchorInfo | null, current: LocationInfo): string | null {
  if (click.defaultPrevented || click.button !== 0) return null;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (!anchor) return null;
  if ((anchor.target && anchor.target !== "_self") || anchor.download) return null;
  let url: URL;
  try {
    url = new URL(anchor.href, `${current.origin}${current.pathname}${current.search}`);
  } catch {
    return null;
  }
  if (url.origin !== current.origin) return null;
  if (url.pathname === current.pathname && url.search === current.search) return null;
  return url.pathname + url.search + url.hash;
}

export type NavigateInfo = {
  navigationType: string;
  cancelable: boolean;
  hashChange: boolean;
  downloadRequest: string | null;
};

/** Чи скасовувати подію Navigation API (лише кнопки «Назад/Вперед», `traverse`). */
export function shouldBlockTraverse(e: NavigateInfo, active: boolean, bypass: boolean): boolean {
  return (
    active &&
    !bypass &&
    e.navigationType === "traverse" &&
    e.cancelable &&
    !e.hashChange &&
    e.downloadRequest == null
  );
}
