import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AccountOrderSummary, AccountUser, OrderDetail } from "../../../../shared/dto";
import { Alert, Button, SectionHeading, Skeleton, StatusBadge } from "../../../components/ui";
import { api, ApiError } from "../../../lib/api";
import { formatCentavos, formatDate } from "../../../lib/format";
import {
  OrderActions,
  OrderEligibilityHints,
  OrderTimeline,
  ReturnStatusBadge,
  ReturnSummaryCard,
} from "./OrderShared";

interface OrderHistorySectionProps {
  user: AccountUser;
}

export function OrderHistorySection({ user }: OrderHistorySectionProps) {
  const [orders, setOrders] = useState<AccountOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [orderFeedback, setOrderFeedback] = useState<string | null>(null);
  const [expandedOrderNumber, setExpandedOrderNumber] = useState<string | null>(null);
  const [orderDetails, setOrderDetails] = useState<Record<string, OrderDetail>>({});
  const [detailLoading, setDetailLoading] = useState<string | null>(null);
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});

  const loadOrders = useCallback(async (signal?: AbortSignal) => {
    try {
      const body = await api<{ orders: AccountOrderSummary[] }>("/api/account/orders", { signal });
      if (signal?.aborted) return;
      setOrders(body.orders);
      setOrdersError(null);
    } catch (caught) {
      if (signal?.aborted) return;
      setOrdersError(
        caught instanceof ApiError
          ? caught.message
          : "We could not load your orders. Check your connection and try again.",
      );
    } finally {
      if (!signal?.aborted) setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setOrdersLoading(true);
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [user, loadOrders]);

  async function loadOrderDetail(orderNumber: string) {
    setDetailLoading(orderNumber);
    setDetailErrors((previous) => {
      if (!(orderNumber in previous)) return previous;
      const next = { ...previous };
      delete next[orderNumber];
      return next;
    });
    try {
      const body = await api<{ order: OrderDetail }>("/api/account/orders/" + encodeURIComponent(orderNumber));
      setOrderDetails((previous) => ({ ...previous, [body.order.orderNumber]: body.order }));
    } catch (caught) {
      setDetailErrors((previous) => ({
        ...previous,
        [orderNumber]:
          caught instanceof ApiError
            ? caught.status === 404
              ? "We could not find that order in your account. Refresh the page and try again."
              : caught.message
            : "We could not load this order's details. Check your connection and try again.",
      }));
    } finally {
      setDetailLoading((current) => (current === orderNumber ? null : current));
    }
  }

  function toggleOrderDetails(orderNumber: string) {
    if (expandedOrderNumber === orderNumber) {
      setExpandedOrderNumber(null);
      return;
    }
    setExpandedOrderNumber(orderNumber);
    void loadOrderDetail(orderNumber);
  }

  async function handleOrderUpdated(updated: OrderDetail, message: string) {
    setOrderDetails((previous) => ({ ...previous, [updated.orderNumber]: updated }));
    setOrderFeedback(`${updated.orderNumber}: ${message}`);
    const tasks: Promise<void>[] = [loadOrders()];
    if (expandedOrderNumber === updated.orderNumber) {
      tasks.push(loadOrderDetail(updated.orderNumber));
    }
    await Promise.all(tasks);
  }

  function handleOrderStale(orderNumber: string) {
    void loadOrders();
    if (expandedOrderNumber === orderNumber) {
      void loadOrderDetail(orderNumber);
    }
  }

  return (
    <section className="mt-6 rounded-panel border border-line bg-surface p-5 sm:mt-8 sm:p-8">
      <SectionHeading
        title="Order history"
        description="Orders placed while signed in appear here with their current status."
        action={
          <Link
            to="/track-order"
            className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
          >
            Track a guest order
          </Link>
        }
      />
      {orderFeedback ? (
        <div className="mt-4" aria-live="polite">
          <Alert tone="success">{orderFeedback}</Alert>
        </div>
      ) : null}
      {ordersError ? (
        <div className="mt-4">
          <Alert tone="error">
            {ordersError}
            <button
              type="button"
              onClick={() => {
                setOrdersLoading(true);
                void loadOrders();
              }}
              className="mt-2 inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 sm:min-h-0"
            >
              Try again
            </button>
          </Alert>
        </div>
      ) : null}
      {ordersLoading ? (
        <div className="mt-5 space-y-3" role="status" aria-label="Loading orders">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      ) : orders.length === 0 ? (
        ordersError ? null : (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-surface border border-dashed border-line-strong bg-paper px-5 py-8 text-center">
            <div className="space-y-1">
              <p className="text-sm font-medium text-ink">No orders yet</p>
              <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted">
                Orders you place while signed in appear here with their current status.
              </p>
            </div>
            <Link
              to="/products"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/40 hover:bg-paper-deep sm:min-h-10"
            >
              Browse the collection
            </Link>
          </div>
        )
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {orders.map((order) => {
            const expanded = expandedOrderNumber === order.orderNumber;
            const detailId = "account-order-detail-" + order.orderNumber;
            const detail = orderDetails[order.orderNumber];
            const detailError = detailErrors[order.orderNumber];
            const loadingDetail = detailLoading === order.orderNumber;
            return (
              <li key={order.id} className="py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <Link
                      to={"/order/" + order.orderNumber}
                      className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 sm:min-h-0"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="text-xs text-muted">
                      {formatDate(order.createdAt)} · {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
                    </p>
                    {order.latestReturnStatus ? (
                      <div className="mt-2">
                        <ReturnStatusBadge status={order.latestReturnStatus} />
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:justify-end">
                    <StatusBadge status={order.status} />
                    <span className="text-sm tabular-nums">{formatCentavos(order.totalCentavos)}</span>
                  </div>
                </div>

                <OrderActions
                  orderNumber={order.orderNumber}
                  canCancel={order.canCancel}
                  canReturnRequest={order.canReturnRequest}
                  status={order.status}
                  latestReturnStatus={order.latestReturnStatus}
                  showHints={false}
                  className="mt-3"
                  onUpdated={(updated, message) => {
                    void handleOrderUpdated(updated, message);
                  }}
                  onStale={() => handleOrderStale(order.orderNumber)}
                />

                <div className="mt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-expanded={expanded}
                    aria-controls={detailId}
                    onClick={() => toggleOrderDetails(order.orderNumber)}
                    className="w-full justify-start sm:w-auto"
                  >
                    {expanded ? "Hide details" : "View details"}
                  </Button>
                </div>

                {expanded ? (
                  <div id={detailId} className="mt-2 space-y-4 rounded-surface border border-line bg-paper p-4">
                    {loadingDetail && !detail ? (
                      <div className="space-y-2" role="status" aria-label="Loading order details">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    ) : null}
                    {detailError ? <Alert tone="error">{detailError}</Alert> : null}
                    {detail ? (
                      <>
                        <div className="min-w-0">
                          <h3 className="text-sm font-medium text-ink">Order timeline</h3>
                          <p className="mt-1 text-xs text-muted">Updates visible to you, oldest first.</p>
                          <div className="mt-4">
                            <OrderTimeline events={detail.events} />
                          </div>
                        </div>
                        {detail.latestReturn ? <ReturnSummaryCard latestReturn={detail.latestReturn} /> : null}
                        <OrderEligibilityHints
                          order={{
                            status: detail.status,
                            canCancel: detail.canCancel,
                            canReturnRequest: detail.canReturnRequest,
                            latestReturnStatus: detail.latestReturn?.status ?? null,
                          }}
                        />
                      </>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
