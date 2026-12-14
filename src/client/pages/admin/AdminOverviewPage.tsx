import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AdminOrderSummary, AdminOverview } from "../../../shared/dto";
import { AdminPageHeader, AdminPageSkeleton, Card, StatCard, Td, TableShell, Th } from "../../components/admin";
import { ErrorNotice, StatusBadge } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, formatDateTime } from "../../lib/format";

const COUNT = new Intl.NumberFormat("en-PH");

export default function AdminOverviewPage() {
  const [data, setData] = useState<{ overview: AdminOverview; orders: AdminOrderSummary[] } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    Promise.all([
      api<{ overview: AdminOverview }>("/api/admin/overview", { signal: controller.signal }),
      api<{ orders: AdminOrderSummary[] }>("/api/admin/orders", { signal: controller.signal }),
    ])
      .then(([overview, orders]) => setData({ overview: overview.overview, orders: orders.orders.slice(0, 5) }))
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

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Console"
        title="Overview"
        description="Live counts from the store database. Sales only count completed orders."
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
        <StatCard label="Orders" value={COUNT.format(overview.totalOrders)} hint="All statuses, all time" />
        <StatCard label="Pending" value={COUNT.format(overview.pendingOrders)} hint="Awaiting confirmation" />
        <StatCard label="Completed" value={COUNT.format(overview.completedOrders)} hint="Delivered and closed" />
        <StatCard label="Products" value={COUNT.format(overview.totalProducts)} hint="Including hidden products" />
        <StatCard label="Customers" value={COUNT.format(overview.uniqueCustomers)} hint="Distinct email addresses" />
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl">Latest orders</h2>
          <Link to="/admin/orders" className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0">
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
                        <Link to={"/admin/orders/" + order.id} className="font-medium text-ink hover:text-accent">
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
