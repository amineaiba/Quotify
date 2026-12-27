import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useI18n } from "../lib/i18n/I18nContext";
import { sheetClass } from "../lib/styles";
import { Button } from "./Button";

type Question = { title: string; text?: string; yes: string; no?: string };
type Asked = { id: number; question: Question; answer: (yes: boolean) => void };

const ConfirmContext = createContext<((question: Question) => Promise<boolean>) | null>(null);

/** Asks before something is lost. `await confirm(...)` is true only when the owner agrees. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [asked, setAsked] = useState<Asked | null>(null);
  const last = useRef<Asked | null>(null);

  const confirm = useCallback((question: Question) => {
    last.current?.answer(false);
    return new Promise<boolean>((resolve) => {
      const next: Asked = {
        id: (last.current?.id ?? 0) + 1,
        question,
        answer: (yes) => {
          resolve(yes);
          setAsked((now) => (now === next ? null : now));
        },
      };
      last.current = next;
      setAsked(next);
    });
  }, []);

  // The question belongs to the page that asked it.
  useEffect(() => last.current?.answer(false), [location]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {asked && <ConfirmDialog key={asked.id} {...asked} />}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used within ConfirmProvider");
  return confirm;
}

function ConfirmDialog({ question, answer }: Asked) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  /** Closes first: the focus goes back before the caller goes on. */
  function finish(yes: boolean) {
    dialog.current?.close();
    answer(yes);
  }

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      onClose={(e) => !e.currentTarget.open && answer(false)}
      className={`${sheetClass} sm:max-w-sm`}
    >
      <div className="flex flex-col gap-2 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <h2 id="confirm-title" className="text-xl leading-snug font-semibold text-balance wrap-anywhere">
          {question.title}
        </h2>
        <p id="confirm-text" className="text-ink-2 empty:hidden">
          {question.text}
        </p>
        {/* The safe button comes first, so the dialog opens with the focus on it. */}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button className="flex-1" onClick={() => finish(false)}>
            {question.no ?? t.catalog.cancel}
          </Button>
          <Button variant="danger" className="flex-1" onClick={() => finish(true)}>
            {question.yes}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
