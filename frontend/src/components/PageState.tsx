import type { ReactNode } from "react";
import { useI18n } from "../lib/i18n/I18nContext";
import { Button } from "./Button";

export function Loading() {
  const { t } = useI18n();
  return (
    <div role="status" className="flex w-full max-w-2xl flex-col gap-3 py-4">
      <span className="sr-only">{t.common.loading}</span>
      {[0, 1, 2].map((row) => (
        <div key={row} className="h-20 animate-pulse rounded-xl bg-surface motion-reduce:animate-none" />
      ))}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-2 py-16 text-center">
      <h2 tabIndex={-1} className="text-xl font-semibold">{title}</h2>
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
