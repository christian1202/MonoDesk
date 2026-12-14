import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AdminOrderSummary } from "../../../shared/dto";
import { ORDER_STATUSES } from "../../../shared/order-rules";
import { countryName } from "../../../shared/countries";
import { AdminPageHeader, TableShell, Td, Th } from "../../components/admin";
import { EmptyState, ErrorNotice, PageLoader, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, formatDateTime, pluralise } from "../../lib/format";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrderSummary[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    const params = new URLSearchParams();
    if (status) {
      params.set("status", status);
    }
    if (query) {
      params.set("q", query);
    }
    api<{ orders: AdminOrderSummary[] }>("/api/admin/orders" + (params.toString() ? "?" + params.toString() : ""), {
      signal: controller.signal,
    })
      .then((body) => setOrders(body.orders))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [status, query, attempt]);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Operations"
        title="Orders"
        description="Newest first. Open an order to move it through the status machine; stock is restored automatically on cancellation."
      />

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Order number, name or email"
          aria-label="Search orders"
          className="h-11 w-full max-w-xs rounded-control border border-line-strong bg-surface px-3 text-base outline-none focus:border-accent sm:h-10 sm:text-sm"
        />
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
          className="h-11 rounded-control border border-line-strong bg-surface px-2 text-base sm:h-10 sm:text-sm"
        >
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted">
          {orders === null ? "Loading" : pluralise(orders.length, "order")}
        </p>
      </div>

      {error ? (
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : orders === null ? (
        <PageLoader label="Loading orders" />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders here"
          description="Try a different status or clear the search. New orders appear the moment a customer checks out."
        />
      ) : (
        <>
          <div className="hidden md:block">
            <TableShell>
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Customer</Th>
                  <Th align="right">Items</Th>
                  <Th align="right">Total</Th>
                  <Th>Status</Th>
                  <Th align="right">Placed</Th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="transition-colors hover:bg-paper-deep/50">
                    <Td>
                      <Link to={"/admin/orders/" + order.id} className="font-medium text-ink hover:text-accent">
                        {order.orderNumber}
                      </Link>
                    </Td>
                    <Td>
                      <span className="block text-ink">{order.customerName}</span>
                      <span className="block text-xs text-muted">
                        {order.customerEmail} · {countryName(order.deliveryCountry)}
                      </span>
                    </Td>
                    <Td align="right">{order.itemCount}</Td>
                    <Td align="right">{formatCentavos(order.totalCentavos)}</Td>
                    <Td>
                      <StatusBadge status={order.status} />
                    </Td>
                    <Td align="right">{formatDateTime(order.createdAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          </div>

          <ul className="space-y-3 md:hidden">
            {orders.map((order) => (
              <li key={order.id}>
                <Link
                  to={"/admin/orders/" + order.id}
                  className="block space-y-2 rounded-surface border border-line bg-surface p-4 hover:border-line-strong"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium tabular-nums">{order.orderNumber}</span>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="text-sm text-ink-soft">{order.customerName}</p>
                  <p className="truncate text-xs text-muted">
                    {order.customerEmail} · {countryName(order.deliveryCountry)}
                  </p>
                  <div className="flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
                    <span>
                      {pluralise(order.itemCount, "item")} · {formatDateTime(order.createdAt)}
                    </span>
                    <span className="tabular-nums">{formatCentavos(order.totalCentavos)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
