import { useEffect } from "react";
import { useBlocker } from "react-router-dom";
import { useConfirm } from "../components/Confirm";
import { useI18n } from "./i18n/I18nContext";

/**
 * Asks before typed text is lost: links, browser back, reload and closing the tab.
 * Await the returned function before closing the form in any other way.
 * `within`: pages under this path keep the text, so moving between them asks nothing.
 */
export function useUnsavedGuard(unsaved: boolean, within?: string) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const question = t.common.unsaved;
  const blocker = useBlocker(
    ({ nextLocation }) => unsaved && !(within && nextLocation.pathname.startsWith(within)),
  );

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    let current = true;
    confirm(question).then((leave) => {
      if (!current) return;
      if (leave) blocker.proceed();
      else blocker.reset();
    });
    return () => {
      current = false;
    };
  }, [blocker, confirm, question]);

  useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [unsaved]);

  return async () => !unsaved || confirm(question);
}
