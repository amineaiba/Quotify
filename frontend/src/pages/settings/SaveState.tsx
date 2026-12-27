import { useI18n } from "../../lib/i18n/I18nContext";

type SaveStateProps = { isPending: boolean; isSuccess: boolean; error: unknown };

export function SaveState({ isPending, isSuccess, error }: SaveStateProps) {
  const { t, errorText } = useI18n();
  return (
    <p role="status" className={`text-sm font-medium empty:hidden ${error ? "text-alert" : "text-accent"}`}>
      {error ? errorText(error) : isPending ? t.settings.saving : isSuccess && t.settings.saved}
    </p>
  );
}
