"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { interceptHref, shouldBlockTraverse } from "@/lib/navigation/leave-guard";

/** Мінімальний опис Navigation API (у lib.dom `typescript@5` його немає). */
type NavigateEventLike = Event & {
  navigationType: string;
  cancelable: boolean;
  hashChange: boolean;
  downloadRequest: string | null;
  destination: { key: string };
};
type NavigationLike = EventTarget & {
  traverseTo(key: string): { finished: Promise<unknown> };
};

function getNavigation(): NavigationLike | null {
  const nav = (window as unknown as { navigation?: NavigationLike }).navigation;
  return nav && typeof nav.addEventListener === "function" ? nav : null;
}

type Pending =
  | { kind: "href"; href: string }
  | { kind: "traverse"; key: string }
  | { kind: "run"; run: () => void; leaving: boolean }
  | null;

type Source = { dirty: boolean; released: boolean; sig: string };

type Ctx = {
  setDirty(id: string, dirty: boolean, sig: string): void;
  remove(id: string): void;
  setReleased(id: string, released: boolean): void;
  confirmLeave(run: () => void, leaving: boolean): void;
};

const NOOP_CTX: Ctx = {
  setDirty() {},
  remove() {},
  setReleased() {},
  confirmLeave: (run) => run(),
};

const UnsavedCtx = createContext<Ctx>(NOOP_CTX);

/**
 * Один гард незбережених змін на весь застосунок: форми повідомляють «брудна/чиста» через
 * `useUnsavedChanges`, а провайдер, поки є брудна форма, перехоплює внутрішні посилання (capture-click),
 * кнопки браузера «Назад/Вперед» (Navigation API) і закриття вкладки (`beforeunload`).
 * Єдина модалка «Вийти без збереження?» малюється тут.
 */
export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const sources = useRef(new Map<string, Source>());
  const activeRef = useRef(false);
  const bypassRef = useRef(false);
  const [active, setActive] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  /** «Пропуск» гарда на час виходу; скидається таймером, бо `navigatesuccess` не гарантований (pushState). */
  const bypassTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const armBypass = useCallback(() => {
    bypassRef.current = true;
    clearTimeout(bypassTimer.current);
    bypassTimer.current = setTimeout(() => {
      bypassRef.current = false;
    }, 1500);
  }, []);

  const sync = useCallback(() => {
    const next = [...sources.current.values()].some((s) => s.dirty && !s.released);
    activeRef.current = next;
    setActive(next);
  }, []);

  const ctx = useMemo<Ctx>(
    () => ({
      setDirty(id, dirty, sig) {
        const prev = sources.current.get(id);
        // false -> true або будь-яка нова правка після release: «release» більше не діє.
        const released = !prev || (dirty && !prev.dirty) || prev.sig !== sig ? false : prev.released;
        sources.current.set(id, { dirty, released, sig });
        sync();
      },
      remove(id) {
        sources.current.delete(id);
        sync();
      },
      setReleased(id, released) {
        const prev = sources.current.get(id);
        if (!prev) return;
        sources.current.set(id, { ...prev, released });
        sync();
      },
      confirmLeave(run, leaving) {
        if (!activeRef.current) {
          if (leaving) armBypass();
          run();
        } else setPending({ kind: "run", run, leaving });
      },
    }),
    [sync, armBypass],
  );

  useEffect(() => {
    // Гард знято (форма розмонтована/збережена) — «пропуск» більше не потрібен.
    if (!active) {
      bypassRef.current = false;
      return;
    }

    const onClick = (e: MouseEvent) => {
      if (bypassRef.current) return;
      const found = (e.target as Element | null)?.closest?.("a[href]");
      const anchor = found instanceof HTMLAnchorElement ? found : null;
      const href = interceptHref(
        e,
        anchor && { href: anchor.href, target: anchor.target, download: anchor.hasAttribute("download") },
        { origin: window.location.origin, pathname: window.location.pathname, search: window.location.search },
      );
      if (href === null) return;
      e.preventDefault();
      e.stopPropagation();
      setPending({ kind: "href", href });
    };
    document.addEventListener("click", onClick, true);

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (bypassRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    // Лише `traverse` (кнопки «Назад/Вперед»); внутрішні push/replace самого Next не чіпаємо.
    const nav = getNavigation();
    const onNavigate = (ev: Event) => {
      const e = ev as NavigateEventLike;
      if (!shouldBlockTraverse(e, true, bypassRef.current)) return;
      e.preventDefault();
      setPending({ kind: "traverse", key: e.destination.key });
    };
    nav?.addEventListener("navigate", onNavigate);

    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      nav?.removeEventListener("navigate", onNavigate);
    };
  }, [active]);

  useEffect(() => () => clearTimeout(bypassTimer.current), []);

  // Скидаємо «пропуск», коли навігація завершилась або провалилась.
  useEffect(() => {
    const nav = getNavigation();
    if (!nav) return;
    const reset = () => {
      bypassRef.current = false;
    };
    nav.addEventListener("navigatesuccess", reset);
    nav.addEventListener("navigateerror", reset);
    return () => {
      nav.removeEventListener("navigatesuccess", reset);
      nav.removeEventListener("navigateerror", reset);
    };
  }, []);

  function leave() {
    const p = pending;
    setPending(null);
    if (!p) return;
    if (p.kind === "run") {
      if (p.leaving) armBypass();
      p.run();
    } else if (p.kind === "href") {
      armBypass();
      router.push(p.href);
    } else {
      armBypass();
      try {
        getNavigation()?.traverseTo(p.key).finished.catch(() => window.history.back());
      } catch {
        window.history.back();
      }
    }
  }

  return (
    <UnsavedCtx.Provider value={ctx}>
      {children}
      <ConfirmDialog
        open={pending !== null}
        title="Вийти без збереження?"
        message="Незбережені зміни буде втрачено."
        confirmLabel="Вийти без збереження"
        cancelLabel="Залишитись"
        danger
        onCancel={() => setPending(null)}
        onConfirm={leave}
      />
    </UnsavedCtx.Provider>
  );
}

/**
 * Повідомляє гард, що форма має незбережені зміни. Повертає:
 * - `confirmLeave(run)` — виконати `run` одразу (форма чиста) або після підтвердження «Вийти без збереження»;
 * - `release()` — зняти гард перед навігацією після успішного збереження (будь-яка наступна правка, тобто зміна `signature`, знову вмикає гард);
 * - `restore()` — повернути гард (наприклад, якщо збереження/видалення не вдалося).
 */
export function useUnsavedChanges(dirty: boolean, signature = "") {
  const ctx = useContext(UnsavedCtx);
  const id = useId();

  useEffect(() => {
    ctx.setDirty(id, dirty, signature);
  }, [ctx, id, dirty, signature]);
  useEffect(() => () => ctx.remove(id), [ctx, id]);

  return useMemo(
    () => ({
      confirmLeave: (run: () => void, opts?: { leaving?: boolean }) => ctx.confirmLeave(run, opts?.leaving ?? false),
      release: () => ctx.setReleased(id, true),
      restore: () => ctx.setReleased(id, false),
    }),
    [ctx, id],
  );
}
