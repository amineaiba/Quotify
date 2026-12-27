import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LinkButton } from "../../components/Button";
import { Filters } from "../../components/Filters";
import { Empty, LoadError, Loading } from "../../components/PageState";
import { Row, RowList } from "../../components/Row";
import { Search } from "../../components/Search";
import { Split } from "../../components/Split";
import { OrderStatusTag } from "../../components/Tag";
import { useI18n } from "../../lib/i18n/I18nContext";
import { useRowMotion } from "../../lib/motion";
import { ORDERS_KEY, ordersApi, type OrderStatus } from "../../lib/orders";
import { matches } from "../../lib/search";
import { useFirstShown } from "../../lib/useFirstShown";
import { OrderDetail } from "./OrderDetail";

/** `/orders` is the list, `/orders/:id` opens one. Large screens always show one. */
export function Orders() {
  const { t, price, dateTime } = useI18n();
  const { id } = useParams();
  const navigate = useNavigate();
  const rows = useRowMotion();
  const [filter, setFilter] = useState<"all" | OrderStatus>("all");
  const [search, setSearch] = useState("");
  const { data, error, refetch } = useQuery({ queryKey: ORDERS_KEY, queryFn: ordersApi.list });

  const found = data?.filter(
    ({ status, client, quote }) =>
      (filter === "all" || status === filter) &&
      matches(search, client.name, client.phone_number, ...quote.lines.map((line) => line.name)),
  );
  const first = useFirstShown(found);
  // Looked up in all orders: an open one stays open when its new status leaves the filter.
  const selected = id ? data?.find((order) => order.id === id) : first;

  const list = (
    <>
      <Search label={t.orders.search} value={search} onChange={setSearch} />
      <Filters
        label={t.orders.filter}
        active={filter}
        onChange={(value) => {
          setFilter(value);
          navigate("/orders", { replace: true });
        }}
        options={[
          { value: "all", label: t.orders.all },
          { value: "confirmed", label: t.orders.filters.confirmed },
          { value: "done", label: t.orders.filters.done },
          { value: "cancelled", label: t.orders.filters.cancelled },
        ]}
      />
      {error && !data ? (
        <LoadError error={error} onRetry={refetch} />
      ) : !found ? (
        <Loading />
      ) : found.length ? (
        <div className="shrink-0">
          <RowList ref={rows} label={t.nav.orders}>
            {found.map((order) => (
              <Row
                key={order.id}
                to={`/orders/${order.id}`}
                current={order.id === selected?.id}
                name={order.client.name ?? order.client.phone_number}
                date={dateTime(order.created_at)}
                tag={<OrderStatusTag status={order.status} />}
                amount={price(order.quote.subtotal)}
              />
            ))}
          </RowList>
        </div>
      ) : search ? (
        <Empty title={t.common.noMatch(search)} />
      ) : data?.length ? (
        <Empty title={t.orders.noneInFilter} />
      ) : (
        <Empty title={t.orders.emptyTitle}>
          <p className="mb-5">{t.orders.emptyBody}</p>
          <LinkButton to="/inbox">{t.home.allConversations}</LinkButton>
        </Empty>
      )}
    </>
  );

  return (
    <Split list={list} open={!!id}>
      {selected ? (
        <OrderDetail key={selected.id} order={selected} />
      ) : (
        id && data && <Empty title={t.orders.notFound} />
      )}
    </Split>
  );
}
