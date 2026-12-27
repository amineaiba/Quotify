import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "../../components/Button";
import { Empty, LoadError, Loading } from "../../components/PageState";
import { Search } from "../../components/Search";
import { catalogApi, type CatalogItem, type CatalogItemInput } from "../../lib/catalog";
import { useI18n } from "../../lib/i18n/I18nContext";
import { matches } from "../../lib/search";
import { CatalogItemDialog } from "./CatalogItemDialog";
import { CatalogRow } from "./CatalogRow";

const QUERY_KEY = ["catalog-items"];

export function Catalog() {
  const { t, errorText } = useI18n();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CatalogItem | "new" | null>(null);
  const { data, error, refetch } = useQuery({ queryKey: QUERY_KEY, queryFn: catalogApi.list });
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const save = useMutation({
    mutationFn: (input: CatalogItemInput) =>
      editing && editing !== "new"
        ? catalogApi.update(editing.id, input)
        : catalogApi.create(input),
    onSuccess: () => {
      refresh();
      setEditing(null);
    },
  });
  const remove = useMutation({ mutationFn: catalogApi.remove, onSuccess: refresh });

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
        <Button variant="primary" className="w-full sm:w-auto" onClick={() => open("new")}>
          {t.catalog.add}
        </Button>
      </div>

      {data.length > 0 && <Search label={t.catalog.search} value={search} onChange={setSearch} />}

      <p role="alert" className="font-medium text-alert empty:hidden">
        {remove.error && errorText(remove.error)}
      </p>

      {found.length ? (
        <ul className="divide-y divide-line rounded-xl bg-surface">
          {found.map((item) => (
            <CatalogRow
              key={item.id}
              item={item}
              isDeleting={remove.isPending && remove.variables === item.id}
              onEdit={() => open(item)}
              onDelete={() =>
                window.confirm(t.catalog.confirmRemove(item.name)) && remove.mutate(item.id)
              }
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
