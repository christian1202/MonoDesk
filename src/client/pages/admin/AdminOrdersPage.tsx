import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { AdminOrderSummary } from "../../../shared/dto";
import { ORDER_STATUSES, nextStatuses, type OrderStatus } from "../../../shared/order-rules";
import { countryName } from "../../../shared/countries";
import { AdminPageHeader, AdminPageSkeleton, TableShell, Td, Th } from "../../components/admin";
import { Alert, Button, EmptyState, ErrorNotice, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { statusActionLabel } from "../../lib/order-actions";
import { formatCentavos, formatDateTime, pluralise } from "../../lib/format";

const PAGE_SIZE = 12;

interface AdminOrdersResponse {
  orders: AdminOrderSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function initialStatus(value: string | null): string {
  return value && (ORDER_STATUSES as readonly string[]).includes(value) ? value : "";
}

const EXPORT_LINK_CLASS =
  "inline-flex h-11 min-h-11 items-center justify-center rounded-control border border-line-strong bg-surface px-3.5 text-xs font-medium tracking-wide text-ink transition-[background-color,border-color,color] duration-150 hover:border-ink/40 hover:bg-paper-deep sm:h-10 sm:min-h-10";

export default function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState(() => initialStatus(searchParams.get("status")));
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<AdminOrderSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim();
      if (next !== query) {
        setQuery(next);
        setPage(1);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, query]);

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
    params.set("page", String(page));
    params.set("pageSize", String(PAGE_SIZE));
    api<AdminOrdersResponse>("/api/admin/orders?" + params.toString(), {
      signal: controller.signal,
    })
      .then((body) => {
        setOrders(body.orders);
        setTotal(body.total);
        setTotalPages(body.totalPages);
        setPage((current) => (current === body.page ? current : body.page));
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [status, query, page, attempt]);

  function handleStatusChange(next: string) {
    setStatus(next);
    setPage(1);
    setNotice(null);
    const params = new URLSearchParams(searchParams);
    if (next) {
      params.set("status", next);
    } else {
      params.delete("status");
    }
    setSearchParams(params, { replace: true });
  }

  function goToPage(next: number) {
    if (next === page || next < 1 || next > totalPages) {
      return;
    }
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function advance(order: AdminOrderSummary, next: OrderStatus) {
    if (updatingId !== null) {
      return;
    }
    setUpdatingId(order.id);
    setActionError(null);
    setNotice(null);
    try {
      const body = await api<{ order: { status: OrderStatus; updatedAt: string } }>(
        "/api/admin/orders/" + order.id + "/status",
        { method: "PATCH", body: { status: next } },
      );
      setOrders((current) => {
        if (!current) {
          return current;
        }
        // When filtering by status, an order that just moved on leaves the view.
        if (status && body.order.status !== status) {
          return current.filter((item) => item.id !== order.id);
        }
        return current.map((item) =>
          item.id === order.id ? { ...item, status: body.order.status, updatedAt: body.order.updatedAt } : item,
        );
      });
      if (status && body.order.status !== status) {
        setTotal((current) => Math.max(0, current - 1));
      }
      setNotice(order.orderNumber + " is now " + body.order.status + ".");
      setAttempt((value) => value + 1);
    } catch (reason: unknown) {
      setActionError(reason);
    } finally {
      setUpdatingId(null);
    }
  }

  const exportParams = new URLSearchParams();
  if (status) {
    exportParams.set("status", status);
  }
  if (query) {
    exportParams.set("q", query);
  }
  const exportHref = "/api/admin/orders/export" + (exportParams.toString() ? "?" + exportParams.toString() : "");
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Operations"
        title="Orders"
        description="Newest first. Accept an order or move it to its next step right from this list. Open an order for the address, courier notes and cancellation; stock is restored automatically on cancellation."
      />

      {notice ? (
        <Alert tone="success">
          <div className="flex items-start justify-between gap-4">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="inline-flex min-h-11 shrink-0 items-center text-xs uppercase tracking-[0.12em] underline underline-offset-4 sm:min-h-0"
            >
              Dismiss
            </button>
          </div>
        </Alert>
      ) : null}

      {actionError ? <ErrorNotice error={actionError} /> : null}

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
          onChange={(event) => handleStatusChange(event.target.value)}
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
        <p className="text-xs text-muted" aria-live="polite">
          {orders === null ? "Loading" : pluralise(total, "order")}
        </p>
        <a href={exportHref} download className={EXPORT_LINK_CLASS + " sm:ml-auto"}>
          Export CSV
        </a>
      </div>

      {error ? (
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : orders === null ? (
        <AdminPageSkeleton label="Loading orders" />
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
                  <Th>Payment</Th>
                  <Th>Status</Th>
                  <Th align="right">Placed</Th>
                  <Th align="right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const next = nextStatuses(order.status).find((value) => value !== "Cancelled");
                  return (
                    <tr key={order.id} className="transition-colors hover:bg-paper-deep/50">
                      <Td>
                        <Link
                          to={"/admin/orders/" + order.id}
                          className="font-medium text-ink underline underline-offset-4 hover:text-accent"
                        >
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
                      <Td>{order.paymentMethod}</Td>
                      <Td>
                        <StatusBadge status={order.status} />
                      </Td>
                      <Td align="right">{formatDateTime(order.createdAt)}</Td>
                      <Td align="right">
                        <div className="flex items-center justify-end gap-3">
                          {next ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              loading={updatingId === order.id}
                              disabled={updatingId !== null && updatingId !== order.id}
                              onClick={() => advance(order, next)}
                              aria-label={statusActionLabel(next) + " " + order.orderNumber}
                            >
                              {statusActionLabel(next)}
                            </Button>
                          ) : (
                            <span className="text-xs text-muted">No next step</span>
                          )}
                          <Link
                            to={"/admin/orders/" + order.id}
                            className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 hover:text-ink sm:min-h-0"
                          >
                            View details
                          </Link>
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableShell>
          </div>

          <ul className="space-y-3 md:hidden">
            {orders.map((order) => {
              const next = nextStatuses(order.status).find((value) => value !== "Cancelled");
              return (
                <li key={order.id} className="space-y-3 rounded-surface border border-line bg-surface p-4">
                  <div className="flex items-center justify-between gap-3">
                    <Link
                      to={"/admin/orders/" + order.id}
                      className="inline-flex min-h-11 items-center font-medium tabular-nums underline underline-offset-4"
                    >
                      {order.orderNumber}
                    </Link>
                    <StatusBadge status={order.status} />
                  </div>
                  <p className="text-sm text-ink-soft">{order.customerName}</p>
                  <p className="truncate text-xs text-muted">
                    {order.customerEmail} · {countryName(order.deliveryCountry)}
                  </p>
                  <p className="text-xs text-muted">{order.paymentMethod}</p>
                  <div className="flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
                    <span>
                      {pluralise(order.itemCount, "item")} · {formatDateTime(order.createdAt)}
                    </span>
                    <span className="tabular-nums">{formatCentavos(order.totalCentavos)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
                    {next ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={updatingId === order.id}
                        disabled={updatingId !== null && updatingId !== order.id}
                        onClick={() => advance(order, next)}
                        aria-label={statusActionLabel(next) + " " + order.orderNumber}
                      >
                        {statusActionLabel(next)}
                      </Button>
                    ) : null}
                    <Link
                      to={"/admin/orders/" + order.id}
                      className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 hover:text-ink sm:min-h-0"
                    >
                      View details
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>

          <nav
            aria-label="Orders pagination"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
          >
            <p className="text-xs text-muted tabular-nums">
              Showing {from}–{to} of {pluralise(total, "order")}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => goToPage(page - 1)}
                disabled={page <= 1}
                aria-label="Previous page"
              >
                Previous
              </Button>
              <span className="px-1 text-xs text-muted tabular-nums" aria-live="polite">
                Page {page} of {totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => goToPage(page + 1)}
                disabled={page >= totalPages}
                aria-label="Next page"
              >
                Next
              </Button>
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
