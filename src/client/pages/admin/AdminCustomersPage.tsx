import { useEffect, useState } from "react";
import type { AdminCustomer } from "../../../shared/dto";
import { AdminPageHeader, AdminPageSkeleton, LazyListFooter, TableShell, Td, Th } from "../../components/admin";
import { MapsLink } from "../../components/MapsLink";
import { EmptyState, ErrorNotice } from "../../components/ui";
import { api } from "../../lib/api";
import { countryName } from "../../../shared/countries";
import { formatPhoneDisplay } from "../../../shared/phone";
import { formatCentavos, formatDate } from "../../lib/format";
import { useLazyList } from "../../lib/use-lazy-list";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const lazy = useLazyList(customers ?? [], 12, String(attempt));

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api<{ customers: AdminCustomer[] }>("/api/admin/customers", { signal: controller.signal })
      .then((body) => setCustomers(body.customers))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Relationships"
        title="Customers"
        description="Grouped by email address. Names and contact details come from the most recent order, so a returning customer's latest details win."
      />

      {error ? (
        <ErrorNotice error={error} onRetry={() => setAttempt((value) => value + 1)} />
      ) : customers === null ? (
        <AdminPageSkeleton label="Loading customers" />
      ) : customers.length === 0 ? (
        <EmptyState
          title="No customers yet"
          description="Every distinct email address that places an order is counted here, including cancelled orders."
        />
      ) : (
        <>
          <p className="text-xs text-muted">
            {customers.length} {customers.length === 1 ? "customer" : "customers"}
          </p>

          <div className="hidden xl:block">
            <TableShell>
              <thead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Contact</Th>
                  <Th align="right">Orders</Th>
                  <Th align="right">Completed</Th>
                  <Th align="right">Completed value</Th>
                  <Th align="right">Last order</Th>
                </tr>
              </thead>
              <tbody>
                {lazy.visible.map((customer) => (
                  <tr key={customer.email} className="transition-colors hover:bg-paper-deep/50">
                    <Td>
                      <span className="block font-medium text-ink">{customer.name}</span>
                      <span className="block text-xs text-muted">{customer.email}</span>
                    </Td>
                    <Td>
                      <span className="block text-xs">{formatPhoneDisplay(customer.contactNumber)}</span>
                      <span className="block text-xs text-muted">{countryName(customer.deliveryCountry)}</span>
                      <span className="block max-w-[240px] truncate text-xs text-muted">
                        {customer.deliveryAddress}
                      </span>
                      <MapsLink
                        address={customer.deliveryAddress}
                        country={countryName(customer.deliveryCountry)}
                        label="Google Maps"
                        className="mt-1.5"
                      />
                    </Td>
                    <Td align="right">{customer.orderCount}</Td>
                    <Td align="right">{customer.completedOrders}</Td>
                    <Td align="right">{formatCentavos(customer.completedCentavos)}</Td>
                    <Td align="right">{formatDate(customer.lastOrderAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          </div>

          <ul className="space-y-3 xl:hidden">
            {lazy.visible.map((customer) => (
              <li key={customer.email} className="space-y-2 rounded-surface border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{customer.name}</p>
                    <p className="truncate text-xs text-muted">{customer.email}</p>
                  </div>
                  <span className="whitespace-nowrap text-xs text-muted tabular-nums">
                    {customer.orderCount} orders
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {formatPhoneDisplay(customer.contactNumber)} · {countryName(customer.deliveryCountry)}
                </p>
                <p className="text-xs text-muted">{customer.deliveryAddress}</p>
                <MapsLink
                  address={customer.deliveryAddress}
                  country={countryName(customer.deliveryCountry)}
                  label="Google Maps"
                />
                <div className="flex items-center justify-between border-t border-line pt-2 text-xs">
                  <span className="text-muted">
                    {customer.completedOrders} completed · {formatDate(customer.lastOrderAt)}
                  </span>
                  <span className="tabular-nums">{formatCentavos(customer.completedCentavos)}</span>
                </div>
              </li>
            ))}
          </ul>

          <LazyListFooter
            shown={lazy.visible.length}
            total={lazy.total}
            hasMore={lazy.hasMore}
            onShowMore={lazy.showMore}
            sentinelRef={lazy.sentinelRef}
          />
        </>
      )}
    </div>
  );
}
