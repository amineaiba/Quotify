import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../lib/i18n/I18nContext";
import { paperClass } from "../lib/styles";
import { Button } from "./Button";
import { Icon } from "./shell/Icon";

type Toast = {
  text: string;
  /** The message stays until a returned promise ends. */
  action?: { label: string; onClick: () => unknown };
  /** A success leaves by itself, an error waits for the owner. */
  tone?: "success" | "error";
};

const SHOWN_MS = 4000;
const SHOWN_WITH_ACTION_MS = 8000;

/** A message nobody asked for: built when its turn comes, null if no longer needed. */
type Later = () => Toast | null;

const ToastContext = createContext<((toast: Toast | Later) => void) | null>(null);

/** One message at a time: a new one replaces the last, a `Later` one waits for it to leave. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [key, setKey] = useState(0);
  const current = useRef<Toast | null>(null);
  const waiting = useRef<Later>(undefined);
  const put = useCallback((next: Toast | null) => {
    current.current = next;
    setToast(next);
    setKey((last) => last + 1);
  }, []);
  const show = useCallback(
    (next: Toast | Later) => {
      if (typeof next !== "function") put(next);
      else if (current.current) waiting.current = next;
      else put(next());
    },
    [put],
  );
  function done(gone: Toast) {
    if (current.current !== gone) return;
    put(waiting.current?.() ?? null);
    waiting.current = undefined;
  }

  const message = toast && (
    <Message key={key} toast={toast} onDone={() => done(toast)} />
  );
  const failed = toast?.tone === "error";

  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* Both regions are always in the page: screen readers only announce what changes inside one. */}
      <div className="toasts">
        <div role="status">{!failed && message}</div>
        <div role="alert">{failed && message}</div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used within ToastProvider");
  return show;
}

function Message({ toast: { text, action, tone = "success" }, onDone }: { toast: Toast; onDone: () => void }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const failed = tone === "error";
  const stays = failed || hovered || focused || busy;
  const shownMs = action ? SHOWN_WITH_ACTION_MS : SHOWN_MS;

  useEffect(() => {
    if (stays) return;
    const timer = setTimeout(async () => {
      await box.current?.animate({ opacity: 0 }, 150).finished;
      done.current();
    }, shownMs);
    return () => clearTimeout(timer);
  }, [stays, shownMs]);

  async function act() {
    setBusy(true);
    await action?.onClick();
    onDone();
  }

  return (
    <div
      ref={box}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="toast"
    >
      <span className={`toast-stub ${paperClass[failed ? "pink" : "blue"]}`}>
        <Icon path={failed ? "M12 6v7M12 17.5h.01" : "M5 12.5l5 5L19 7"} className="stroke-[2.4]" />
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end">
        <p className="flex-[1_1_11rem] py-3 ps-3 pe-4 leading-snug font-medium text-pretty wrap-anywhere">{text}</p>
        {action && (
          <Button
            size="sm"
            className="me-1 border-transparent font-semibold text-accent"
            pending={busy && action.label}
            onClick={act}
          >
            {action.label}
          </Button>
        )}
      </div>
      {failed && (
        <button
          type="button"
          aria-label={t.common.close}
          onClick={onDone}
          className="me-1 grid size-11 shrink-0 place-items-center rounded-lg text-xl text-ink-3 hover:bg-surface-2"
        >
          ×
        </button>
      )}
    </div>
  );
}
