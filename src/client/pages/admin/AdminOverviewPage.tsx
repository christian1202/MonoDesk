import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { AdminOrderSummary, AdminOverview } from "../../../shared/dto";
import { AdminSalesChart } from "../../components/AdminSalesChart";
import { AdminPageHeader, AdminPageSkeleton, Card, StatCard, TableShell, Td, Th } from "../../components/admin";
import { ErrorNotice, StatusBadge, cx } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, formatDateTime, pluralise } from "../../lib/format";

const COUNT = new Intl.NumberFormat("en-PH");

function greetingNow(): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Manila" }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

const TODAY_FORMAT = new Intl.DateTimeFormat("en-PH", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "Asia/Manila",
});

function todayLabel(): string {
  return TODAY_FORMAT.format(new Date());
}

function AlertCard({
  label,
  count,
  hint,
  active,
  href,
  cta,
  children,
}: {
  label: string;
  count: number;
  hint: string;
  active: boolean;
  href: string;
  cta: string;
  children?: ReactNode;
}) {
  return (
    <section
      className={cx(
        "flex flex-col rounded-surface border border-line bg-surface p-5",
        active && "border-l-2 border-l-accent",
      )}
      aria-label={label}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">{label}</p>
          <p className="mt-1 font-display text-3xl leading-none tabular-nums">{COUNT.format(count)}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">{hint}</p>
        </div>
        <span
          className={cx(
            "inline-flex shrink-0 items-center rounded-pill border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em]",
            active ? "border-[#e2d2b2] bg-[#f5eddd] text-[#7a5a20]" : "border-[#c9dcc3] bg-[#e9f2e6] text-[#3a6335]",
          )}
        >
          {active ? "Action" : "Clear"}
        </span>
      </div>
      {children ? <div className="mt-4 flex-1">{children}</div> : null}
      <div className="mt-4 border-t border-line pt-3">
        <Link
          to={href}
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-ink underline-offset-4 hover:text-accent hover:underline sm:min-h-0"
        >
          {cta}
          <svg
            viewBox="0 0 16 16"
            className="size-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </Link>
      </div>
    </section>
  );
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<{ overview: AdminOverview; orders: AdminOrderSummary[] } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    Promise.all([
      api<{ overview: AdminOverview }>("/api/admin/overview", { signal: controller.signal }),
      api<{ orders: AdminOrderSummary[] }>("/api/admin/orders?page=1&pageSize=5", { signal: controller.signal }),
    ])
      .then(([overview, orders]) => setData({ overview: overview.overview, orders: orders.orders }))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  if (error) {
    return (
      <div className="space-y-6">
        <AdminPageHeader eyebrow="Console" title="Overview" />
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  if (!data) {
    return <AdminPageSkeleton rows={5} label="Loading overview" />;
  }

  const { overview, orders } = data;
  const pendingOrders = overview.pendingOrders;
  const lowStockCount = overview.lowStockCount;
  const lowStockThreshold = overview.lowStockThreshold;
  const openReturns = overview.openReturns;
  const requestedReturns = overview.requestedReturns;
  const approvedAwaiting = Math.max(0, openReturns - requestedReturns);
  const hasAlerts = pendingOrders > 0 || lowStockCount > 0 || openReturns > 0;

  const pendingHint =
    pendingOrders === 0
      ? "Nothing waiting for confirmation."
      : pluralise(pendingOrders, "order") + " awaiting confirmation.";
  const lowStockHint =
    lowStockCount === 0
      ? "All active products are above " + lowStockThreshold + " units."
      : pluralise(lowStockCount, "product") + " at or below " + lowStockThreshold + " units.";
  const returnsHint =
    openReturns === 0
      ? "No return requests are open."
      : pluralise(requestedReturns, "request") +
        " waiting for a decision" +
        (approvedAwaiting > 0 ? ", " + approvedAwaiting + " approved awaiting receipt" : "") +
        ".";

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow={greetingNow() + " · " + todayLabel()}
        title="Overview"
        description="A live snapshot of your store: sales, orders, stock and returns. Sales totals count completed orders; the chart counts every order that was not cancelled."
        action={
          <Link
            to="/admin/products"
            className="inline-flex min-h-11 items-center rounded-control border border-line-strong bg-surface px-4 text-sm hover:bg-paper-deep sm:min-h-0 sm:py-2"
          >
            Manage products
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total sales"
          value={formatCentavos(overview.completedSalesCentavos)}
          hint={COUNT.format(overview.completedOrders) + " completed orders"}
          emphasis
        />
        <StatCard label="Total orders" value={COUNT.format(overview.totalOrders)} hint="All statuses, all time" />
        <StatCard label="Pending orders" value={COUNT.format(overview.pendingOrders)} hint="Awaiting confirmation" />
        <StatCard label="Completed orders" value={COUNT.format(overview.completedOrders)} hint="Delivered and closed" />
        <StatCard
          label="Total products"
          value={COUNT.format(overview.totalProducts)}
          hint="Including hidden products"
        />
        <StatCard
          label="Total customers"
          value={COUNT.format(overview.uniqueCustomers)}
          hint="Distinct email addresses"
        />
      </div>

      <section className="space-y-4" aria-labelledby="alerts-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">Operational</p>
            <h2 id="alerts-heading" className="mt-1 text-xl sm:text-2xl">
              Alerts
            </h2>
          </div>
          <p className="text-xs text-muted">{hasAlerts ? "Items below need a look" : "All clear right now"}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <AlertCard
            label="Pending orders"
            count={pendingOrders}
            hint={pendingHint}
            active={pendingOrders > 0}
            href="/admin/orders?status=Pending"
            cta="Review pending orders"
          >
            {overview.pendingOrderPreview.length === 0 ? (
              <p className="rounded-surface bg-paper-deep/60 px-4 py-6 text-center text-xs text-muted">
                No pending orders to preview.
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {overview.pendingOrderPreview.map((order) => (
                  <li key={order.id} className="flex items-start justify-between gap-3 py-2.5 last:pb-0">
                    <div className="min-w-0">
                      <Link
                        to={"/admin/orders/" + order.id}
                        className="inline-flex min-h-11 items-center font-medium tabular-nums text-ink underline-offset-4 hover:text-accent hover:underline sm:min-h-0"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="truncate text-xs text-muted">
                        {order.customerName} · {pluralise(order.itemCount, "item")}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm tabular-nums text-ink">{formatCentavos(order.totalCentavos)}</p>
                      <p className="text-[11px] text-muted">{formatDateTime(order.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {pendingOrders > overview.pendingOrderPreview.length ? (
              <p className="mt-2 text-[11px] text-muted">
                Showing the {overview.pendingOrderPreview.length} most recent of {pendingOrders} pending orders.
              </p>
            ) : null}
          </AlertCard>

          <AlertCard
            label="Low stock"
            count={lowStockCount}
            hint={lowStockHint}
            active={lowStockCount > 0}
            href="/admin/products?lowStock=1"
            cta="Review low stock"
          >
            {overview.lowStockProducts.length === 0 ? (
              <p className="rounded-surface bg-paper-deep/60 px-4 py-6 text-center text-xs text-muted">
                No low-stock products right now.
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {overview.lowStockProducts.map((product) => (
                  <li key={product.id}>
                    <Link
                      to="/admin/products?lowStock=1"
                      className="flex items-center gap-3 py-2.5 transition-colors hover:text-accent"
                    >
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt=""
                          loading="lazy"
                          className="size-10 shrink-0 rounded-control border border-line bg-paper-deep object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="grid size-10 shrink-0 place-items-center rounded-control border border-line bg-paper-deep text-xs font-medium text-muted"
                        >
                          {product.name.trim().charAt(0).toUpperCase() || "?"}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{product.name}</span>
                        <span className="block text-[11px] text-muted">
                          {product.isBundle ? "Bundle" : product.hasVariants ? "Variant stock" : "Stock"} ·{" "}
                          {COUNT.format(product.stock)} left
                        </span>
                      </span>
                      <span className="shrink-0 rounded-pill border border-[#e2d2b2] bg-[#f5eddd] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#7a5a20]">
                        {product.stock} / {lowStockThreshold}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {lowStockCount > overview.lowStockProducts.length ? (
              <p className="mt-2 text-[11px] text-muted">
                Showing {overview.lowStockProducts.length} of {lowStockCount} low-stock products.
              </p>
            ) : null}
          </AlertCard>

          <AlertCard
            label="Open returns"
            count={openReturns}
            hint={returnsHint}
            active={openReturns > 0}
            href="/admin/returns"
            cta="Manage returns"
          >
            <div className="grid grid-cols-2 gap-3 border-t border-line pt-3">
              <div className="rounded-surface bg-paper-deep/60 px-3 py-3">
                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">Requested</p>
                <p className="mt-1 font-display text-xl tabular-nums">{COUNT.format(requestedReturns)}</p>
              </div>
              <div className="rounded-surface bg-paper-deep/60 px-3 py-3">
                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">Approved</p>
                <p className="mt-1 font-display text-xl tabular-nums">{COUNT.format(approvedAwaiting)}</p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Requested returns need a decision; approved returns are awaiting the parcel.
            </p>
          </AlertCard>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="sales-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">Performance</p>
            <h2 id="sales-heading" className="mt-1 text-xl sm:text-2xl">
              Sales, last 14 days
            </h2>
          </div>
          <p className="text-xs text-muted">Manila time · Cancelled orders excluded</p>
        </div>
        <Card className="sm:p-6">
          <AdminSalesChart series={overview.salesSeries} />
        </Card>
      </section>

      <section className="space-y-4" aria-labelledby="latest-orders-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-muted">Recent activity</p>
            <h2 id="latest-orders-heading" className="mt-1 text-xl sm:text-2xl">
              Latest orders
            </h2>
          </div>
          <Link
            to="/admin/orders"
            className="inline-flex min-h-11 items-center text-xs font-medium uppercase tracking-[0.14em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
          >
            All orders
          </Link>
        </div>

        {orders.length === 0 ? (
          <Card>
            <p className="text-sm text-muted">No orders yet. Place one from the storefront to see it appear here.</p>
          </Card>
        ) : (
          <>
            <div className="hidden md:block">
              <TableShell>
                <thead>
                  <tr>
                    <Th>Order</Th>
                    <Th>Customer</Th>
                    <Th>Status</Th>
                    <Th align="right">Total</Th>
                    <Th align="right">Placed</Th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id} className="transition-colors hover:bg-paper-deep/60">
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
                        <span className="block text-xs text-muted">{order.customerEmail}</span>
                      </Td>
                      <Td>
                        <StatusBadge status={order.status} />
                      </Td>
                      <Td align="right">{formatCentavos(order.totalCentavos)}</Td>
                      <Td align="right">{formatDateTime(order.createdAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableShell>
            </div>

            <ul className="space-y-2 md:hidden">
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
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>{formatDateTime(order.createdAt)}</span>
                      <span className="tabular-nums">{formatCentavos(order.totalCentavos)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
