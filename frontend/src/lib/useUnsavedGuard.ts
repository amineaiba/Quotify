import { useEffect } from "react";
import { useBlocker } from "react-router-dom";
import { useI18n } from "./i18n/I18nContext";

/**
 * Asks before typed text is lost: links, browser back, reload and closing the tab.
 * Call the returned function before closing the form in any other way.
 */
export function useUnsavedGuard(unsaved: boolean) {
  const { t } = useI18n();
  const question = t.common.unsaved;
  const blocker = useBlocker(unsaved);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    // The timeout lets the router finish undoing a browser "back" first.
    if (window.confirm(question)) setTimeout(blocker.proceed);
    else blocker.reset();
  }, [blocker, question]);

  useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsaved]);

  return () => !unsaved || window.confirm(question);
}
