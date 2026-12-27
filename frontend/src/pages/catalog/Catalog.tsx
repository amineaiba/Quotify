import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "../../components/Button";
import { Empty, LoadError, Loading } from "../../components/PageState";
import { Search } from "../../components/Search";
import { useToast } from "../../components/Toast";
import { CATALOG_KEY, catalogApi, type CatalogItem, type CatalogItemInput } from "../../lib/catalog";
import { download } from "../../lib/download";
import { useI18n } from "../../lib/i18n/I18nContext";
import { useRowMotion } from "../../lib/motion";
import { matches } from "../../lib/search";
import { CatalogItemDialog } from "./CatalogItemDialog";
import { CatalogRow } from "./CatalogRow";
import { ImportDialog } from "./ImportDialog";

export function Catalog() {
  const { t, errorText } = useI18n();
  const toast = useToast();
  const list = useRowMotion();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CatalogItem | "new" | null>(null);
  const [marked, setMarked] = useState<CatalogItem | null>(null);
  const [importing, setImporting] = useState(false);
  const { data, error, refetch } = useQuery({ queryKey: CATALOG_KEY, queryFn: catalogApi.list });

  /** Shows the item in the list, even if the search would hide it. */
  async function show(item: CatalogItem) {
    await queryClient.invalidateQueries({ queryKey: CATALOG_KEY });
    setSearch((query) => (matches(query, item.name) ? query : ""));
    setMarked(item);
  }

  async function undoRemove(item: CatalogItem) {
    const { name, unit, tiers } = item;
    try {
      await show(
        await catalogApi.create({
          name,
          unit,
          tiers: tiers.map(({ min_qty, unit_price }) => ({ min_qty, unit_price })),
        }),
      );
      toast({ text: t.catalog.restored(name) });
    } catch (error) {
      toast({
        tone: "error",
        text: `${t.catalog.restoreFailed(name)} ${errorText(error)}`,
        action: { label: t.common.retry, onClick: () => undoRemove(item) },
      });
    }
  }

  const save = useMutation({
    mutationFn: (input: CatalogItemInput) =>
      editing && editing !== "new"
        ? catalogApi.update(editing.id, input)
        : catalogApi.create(input),
    onSuccess: async (item) => {
      await show(item);
      setEditing(null);
      toast({ text: editing === "new" ? t.catalog.added(item.name) : t.common.itemSaved(item.name) });
    },
  });

  const exportFile = useMutation({
    mutationFn: catalogApi.export,
    onSuccess: (file) => {
      download(t.catalog.csv.exportFile, file);
      toast({ text: t.catalog.csv.exported });
    },
    onError: (error) =>
      toast({
        tone: "error",
        text: errorText(error),
        action: { label: t.common.retry, onClick: (): void => exportFile.mutate() },
      }),
  });

  function open(item: CatalogItem | "new") {
    save.reset();
    setEditing(item);
  }

  if (error && !data) return <LoadError error={error} onRetry={refetch} />;
  if (!data) return <Loading />;

  const found = data.filter((item) => matches(search, item.name));

  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-2">{t.catalog.intro}</p>
        {/* On a phone the file actions sit in a small row under the main one. */}
        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:items-center">
          <Button
            id="add-item"
            variant="primary"
            className="w-full sm:order-last sm:w-auto"
            onClick={() => open("new")}
          >
            {t.catalog.add}
          </Button>
          <Button size="sm" className="flex-1 sm:flex-none" onClick={() => setImporting(true)}>
            {t.catalog.csv.import}
          </Button>
          {data.length > 0 && (
            <Button
              size="sm"
              className="flex-1 sm:flex-none"
              pending={exportFile.isPending && t.catalog.csv.export}
              onClick={() => exportFile.mutate()}
            >
              {t.catalog.csv.export}
            </Button>
          )}
        </div>
      </div>

      {data.length > 0 && (
        <Search
          label={t.catalog.search}
          value={search}
          onChange={(query) => {
            setSearch(query);
            setMarked(null);
          }}
        />
      )}

      {found.length ? (
        <ul key={search} ref={list} className="divide-y divide-line rounded-xl bg-surface">
          {found.map((item) => (
            <CatalogRow
              key={item.id}
              item={item}
              mark={marked?.id === item.id ? marked : null}
              onEdit={() => open(item)}
              onUndo={undoRemove}
            />
          ))}
        </ul>
      ) : data.length ? (
        <Empty title={t.common.noMatch(search)} />
      ) : (
        <Empty title={t.catalog.emptyTitle}>
          <p className="mb-3">{t.catalog.emptyBody}</p>
          <p className="text-[15px] text-ink-3">{t.catalog.emptyExample}</p>
        </Empty>
      )}

      {importing && (
        <ImportDialog
          isEmpty={!data.length}
          onClose={() => setImporting(false)}
          onImported={() => {
            setSearch("");
            setMarked(null);
          }}
        />
      )}

      {editing && (
        <CatalogItemDialog
          item={editing === "new" ? null : editing}
          isSaving={save.isPending}
          errorMessage={save.error && errorText(save.error)}
          onCancel={() => setEditing(null)}
          onSave={save.mutate}
        />
      )}
    </div>
  );
}
