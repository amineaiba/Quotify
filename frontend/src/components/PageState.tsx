import type { ReactNode } from "react";
import { useI18n } from "../lib/i18n/I18nContext";
import { Button } from "./Button";

export function Loading() {
  const { t } = useI18n();
  return (
    <p role="status" className="py-16 text-center text-ink-3">
      {t.common.loading}
    </p>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-16 text-center">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="text-ink-2">{children}</div>
    </div>
  );
}

export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t, errorText } = useI18n();
  return (
    <div role="alert">
      <Empty title={t.common.loadFailed}>
        <p className="mb-5">{errorText(error)}</p>
        <Button onClick={onRetry}>{t.common.retry}</Button>
      </Empty>
    </div>
  );
}
