import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { CartPreview } from "../../../shared/dto";
import type { CartSnapshot } from "../../lib/cart";
import { cartLineKey, useCart } from "../../lib/cart";
import { QuantityStepper } from "../../components/QuantityStepper";
import { Alert, Button, EmptyState, ErrorNotice, SectionHeading } from "../../components/ui";
import { api } from "../../lib/api";
import { formatCentavos, pluralise } from "../../lib/format";

function productHref(line: CartSnapshot): string {
  return "/products/" + line.slug + (line.variantId != null ? "?variant=" + line.variantId : "");
}

function previewItem(line: CartSnapshot) {
  return {
    productId: line.productId,
    ...(line.variantId != null ? { variantId: line.variantId } : {}),
    quantity: line.quantity,
    seenPriceCentavos: line.priceCentavos,
  };
}

export function CartPage() {
  const { items, subtotalCentavos, setQuantity, remove, clear, refreshPrices } = useCart();
  const [preview, setPreview] = useState<CartPreview | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);

  const signature = items
    .map((line) => cartLineKey(line) + ":" + line.quantity + ":" + line.priceCentavos)
    .join("|");

  useEffect(() => {
    if (items.length === 0) {
      setPreview(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    api<CartPreview>("/api/store/cart/preview", {
      method: "POST",
      signal: controller.signal,
      body: { items: items.map(previewItem) },
    })
      .then((body) => {
        if (controller.signal.aborted) {
          return;
        }
        setPreview(body);
        setPreviewError(null);
        // A product or option deleted from the catalogue is dropped from the local cart entirely.
        const known = new Set(
          body.lines.map((line) => cartLineKey({ productId: line.productId, variantId: line.variantId })),
        );
        for (const line of items) {
          if (!known.has(cartLineKey(line))) {
            remove(line.productId, line.variantId ?? null);
          }
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setPreviewError(reason);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, revision]);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        <EmptyState
          title="Your cart is empty"
          description="Nothing on the desk yet. The collection is eighty-eight objects deep, so there is a starting point for any budget."
          action={
            <Link to="/products">
              <Button>Browse the collection</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const total = preview?.subtotalCentavos ?? subtotalCentavos;
  const itemCount = preview?.itemCount ?? items.reduce((sum, line) => sum + line.quantity, 0);
  const hasIssues = preview?.hasIssues ?? false;
  const priceChanged = preview?.lines.some((line) => line.issue === "price_changed") ?? false;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
      <SectionHeading
        as="h1"
        eyebrow="Cart"
        title="Review your desk"
        description={pluralise(itemCount, "item") + " ready to go. Prices are confirmed again when you place the order."}
      />

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[1.5fr_0.9fr]">
        <div className="space-y-6">
          {previewError ? (
            <ErrorNotice error={previewError} onRetry={() => setRevision((value) => value + 1)} />
          ) : null}

          {hasIssues ? (
            <Alert tone="warning" title="One or more items need attention">
              Stock, options or pricing changed since you added these products. Fix the lines below before checking
              out.
            </Alert>
          ) : null}

          <ul className="divide-y divide-line border-y border-line">
            {items.map((line) => {
              const server =
                preview?.lines.find(
                  (entry) =>
                    entry.productId === line.productId && (entry.variantId ?? null) === (line.variantId ?? null),
                ) ?? null;
              const issue = server?.issue ?? null;
              const variantName = server?.variantName ?? line.variantName ?? null;
              const href = productHref(line);
              const maxQuantity = server ? Math.min(99, Math.max(1, server.stock)) : 99;
              return (
                <li key={cartLineKey(line)} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-start">
                  <Link to={href} className="shrink-0">
                    <img
                      src={line.imageUrl}
                      alt={line.name + (variantName ? " – " + variantName : "")}
                      width={240}
                      height={180}
                      loading="lazy"
                      className="h-24 w-32 rounded-surface border border-line bg-paper-deep object-cover"
                    />
                  </Link>

                  <div className="flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <Link to={href} className="font-display text-lg leading-snug hover:text-accent">
                          {line.name}
                        </Link>
                        {variantName ? (
                          <p className="text-xs text-muted">Option: {variantName}</p>
                        ) : null}
                        {line.bundleItemCount != null && line.bundleItemCount > 0 ? (
                          <p className="text-xs text-muted">
                            Includes {pluralise(line.bundleItemCount, "item")}
                          </p>
                        ) : null}
                        <p className="text-xs text-muted tabular-nums">
                          {formatCentavos(server?.unitPriceCentavos ?? line.priceCentavos)} each
                        </p>
                      </div>
                      <p className="text-sm tabular-nums">
                        {formatCentavos(server?.lineTotalCentavos ?? line.priceCentavos * line.quantity)}
                      </p>
                    </div>

                    {issue && server?.message ? <p className="text-xs text-danger">{server.message}</p> : null}

                    <div className="flex flex-wrap items-center gap-4 pt-1">
                      <QuantityStepper
                        value={line.quantity}
                        max={maxQuantity}
                        onChange={(next) => setQuantity(line.productId, line.variantId ?? null, next)}
                      />
                      <button
                        type="button"
                        onClick={() => remove(line.productId, line.variantId ?? null)}
                        className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
                      >
                        Remove
                      </button>
                    </div>
                    {line.variantId != null ? (
                      <Link
                        to={href}
                        className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
                      >
                        Change option
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" size="sm" className="-ml-3" onClick={clear}>
              Clear cart
            </Button>
            {priceChanged && preview ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  refreshPrices(
                    preview.lines.map((line) => ({
                      productId: line.productId,
                      variantId: line.variantId ?? null,
                      priceCentavos: line.unitPriceCentavos,
                    })),
                  );
                  setRevision((value) => value + 1);
                }}
              >
                Update prices to current
              </Button>
            ) : null}
          </div>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="space-y-4 rounded-panel border border-line bg-surface p-6">
            <h2 className="text-xl">Summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Items</dt>
                <dd className="tabular-nums">{pluralise(itemCount, "piece")}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Delivery</dt>
                <dd className="text-ink-soft">Quoted after checkout</dd>
              </div>
              <div className="flex items-center justify-between border-t border-line pt-3 text-base">
                <dt>Total</dt>
                <dd className="font-medium tabular-nums">{formatCentavos(total)}</dd>
              </div>
            </dl>
            <p className="text-xs leading-relaxed text-muted">
              No payment is collected online in this demo. Delivery is arranged by message after the order is
              confirmed. Have a promo code? Apply it at checkout — the discount is checked by the server.
            </p>
            {hasIssues ? (
              <Button disabled className="w-full" size="lg">
                Resolve items first
              </Button>
            ) : (
              <Link to="/checkout" className="block">
                <Button className="w-full" size="lg" loading={loading && preview === null}>
                  Continue to checkout
                </Button>
              </Link>
            )}
            <Link
              to="/products"
              className="block text-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink"
            >
              Keep shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
