import { useI18n } from "../../lib/i18n/I18nContext";

/** Beside the setting: that it is being saved, or why it was not. The message says "Saved". */
export function SaveState({ isPending, error }: { isPending?: boolean; error: unknown }) {
  const { t, errorText } = useI18n();
  return (
    <>
      <p role="status" className="text-sm font-medium text-accent empty:hidden">
        {isPending && t.settings.saving}
      </p>
      <p role="alert" className="text-sm font-medium text-alert empty:hidden">
        {!!error && errorText(error)}
      </p>
    </>
  );
}
