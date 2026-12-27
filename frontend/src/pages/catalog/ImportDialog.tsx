import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useRef } from "react";
import { Button } from "../../components/Button";
import { useToast } from "../../components/Toast";
import { ApiError } from "../../lib/api";
import { CATALOG_KEY, catalogApi } from "../../lib/catalog";
import { download } from "../../lib/download";
import { useI18n } from "../../lib/i18n/I18nContext";
import { sheetClass } from "../../lib/styles";
import { useUnsavedGuard } from "../../lib/useUnsavedGuard";
import { ImportPreviewList } from "./ImportPreviewList";

type DialogProps = {
  /** An empty catalog is offered a template to start from. */
  isEmpty: boolean;
  onClose: () => void;
  onImported: () => void;
};

export function ImportDialog({ isEmpty, onClose, onImported }: DialogProps) {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const text = t.catalog.csv;

  const preview = useMutation({ mutationFn: catalogApi.previewImport });
  const save = useMutation({
    mutationFn: catalogApi.import,
    onSuccess: async ({ added, changed }) => {
      await queryClient.invalidateQueries({ queryKey: CATALOG_KEY });
      onImported();
      toast({ text: text.done(added, changed) });
      onClose();
    },
  });

  const found = preview.data;
  const toSave = found ? found.new.length + found.changed.length : 0;
  const ready = !!found && !found.errors.length && toSave > 0;
  const canLeave = useUnsavedGuard(ready && !save.isSuccess);
  const failed = preview.error ?? save.error;

  useLayoutEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  async function leave() {
    if (!save.isPending && (await canLeave())) onClose();
  }

  function choose(file: File | undefined) {
    if (!file) return;
    save.reset();
    preview.mutate(file);
  }

  function downloadTemplate() {
    const rows = [["name", "unit", "min_qty", "unit_price"], ...text.examples];
    // The mark at the start tells Excel the file is UTF-8.
    const content = `\uFEFF${rows.map((row) => row.join(";")).join("\r\n")}\r\n`;
    download(text.templateFile, new Blob([content], { type: "text/csv" }));
  }

  const message =
    failed instanceof ApiError && failed.detail in text.file
      ? text.file[failed.detail as keyof typeof text.file]
      : failed && errorText(failed);

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClose={({ currentTarget: el }) => {
        // Only when the browser closed it by itself: a second Escape, or "back" on Android.
        if (el.open || !el.isConnected) return;
        el.showModal();
        leave();
      }}
      aria-labelledby="import-title"
      className={sheetClass}
    >
      <div className="flex flex-col gap-4 p-5 pb-0">
        <h2 id="import-title" className="text-xl font-semibold">
          {text.title}
        </h2>
        {!found && <p className="text-ink-2">{text.intro}</p>}

        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            choose(e.target.files?.[0]);
            // The same file, fixed, can be chosen again.
            e.target.value = "";
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {found && preview.variables && (
            <p className="min-w-0 text-sm text-ink-3 wrap-anywhere">
              <bdi>{preview.variables.name}</bdi>
            </p>
          )}
          <Button
            variant={found || isEmpty ? "secondary" : "primary"}
            size={found ? "sm" : "md"}
            className={found ? "" : "w-full"}
            disabled={save.isPending}
            pending={preview.isPending && text.reading}
            onClick={() => input.current?.click()}
          >
            {found ? text.chooseAnother : text.choose}
          </Button>
          {isEmpty && !found && (
            <Button variant="primary" className="w-full" onClick={downloadTemplate}>
              {text.template}
            </Button>
          )}
        </div>

        {found && <ImportPreviewList preview={found} />}

        <div className="sticky bottom-0 flex flex-col gap-2 bg-surface pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <p role="alert" className="text-sm font-medium text-alert empty:hidden">
            {message || (found?.errors.length ? text.blocked(found.errors.length) : null)}
          </p>
          {found && !found.errors.length && !toSave && (
            <p role="status" className="text-sm text-ink-2">
              {text.nothing}
            </p>
          )}
          <div className="flex gap-2">
            {found && (
              <Button
                variant="primary"
                className="flex-1"
                disabled={!ready}
                pending={save.isPending && text.saving}
                onClick={() => preview.variables && save.mutate(preview.variables)}
              >
                {text.confirm}
              </Button>
            )}
            <Button className={found ? "" : "w-full"} disabled={save.isPending} onClick={leave}>
              {t.catalog.cancel}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
