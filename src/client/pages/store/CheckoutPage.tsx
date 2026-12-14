import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { PAYMENT_METHODS, type PaymentMethod } from "../../../shared/order-rules";
import type { OrderDetail } from "../../../shared/dto";
import { Alert, Button, ErrorNotice, Field, inputClass, SectionHeading, textareaClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useCart } from "../../lib/cart";
import { formatCentavos, pluralise } from "../../lib/format";

interface ChangeNotice {
  productId: number;
  name?: string;
  issue: string;
  message: string;
}

const PAYMENT_COPY: Record<PaymentMethod, string> = {
  "Cash on Delivery": "Pay the courier in cash when the parcel arrives.",
  "E-Wallet": "GCash or Maya. A payment link is sent after confirmation.",
  "Bank Transfer": "BPI or BDO. Details are sent with the order confirmation.",
};

export function CheckoutPage() {
  const navigate = useNavigate();
  const { items, subtotalCentavos, clear } = useCart();
  // Signed-in customers arrive with their saved details already filled in. The session
  // resolves after the first render, so the effect below tops up any empty field once it
  // arrives, without ever overwriting something the customer has typed.
  const { user } = useAuth();
  const [form, setForm] = useState({
    customerName: user?.name ?? "",
    customerEmail: user?.email ?? "",
    contactNumber: user?.contactNumber ?? "",
    deliveryAddress: user?.deliveryAddress ?? "",
    paymentMethod: "Cash on Delivery" as PaymentMethod,
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [changes, setChanges] = useState<ChangeNotice[] | null>(null);
  // Once an order is placed we clear the cart; that must not bounce the
  // customer back to the empty-cart page, so the redirect is skipped after submit.
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      customerName: current.customerName || user.name,
      customerEmail: current.customerEmail || user.email,
      contactNumber: current.contactNumber || (user.contactNumber ?? ""),
      deliveryAddress: current.deliveryAddress || (user.deliveryAddress ?? ""),
    }));
  }, [user]);

  if (items.length === 0 && !submittedRef.current) {
    return <Navigate to="/cart" replace />;
  }

  const errors = fieldErrors(error);
  const itemCount = items.reduce((sum, line) => sum + line.quantity, 0);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setError(null);
    setChanges(null);
    try {
      const body = await api<{ order: OrderDetail }>("/api/store/orders", {
        method: "POST",
        body: {
          customerName: form.customerName,
          customerEmail: form.customerEmail,
          contactNumber: form.contactNumber,
          deliveryAddress: form.deliveryAddress,
          paymentMethod: form.paymentMethod,
          notes: form.notes.trim() ? form.notes : undefined,
          items: items.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
            seenPriceCentavos: line.priceCentavos,
          })),
        },
      });
      window.sessionStorage.setItem("monodesk.lastOrder", JSON.stringify(body.order));
      submittedRef.current = true;
      clear();
      navigate("/order/" + body.order.orderNumber, { state: { order: body.order }, replace: true });
    } catch (reason: unknown) {
      setError(reason);
      if (reason instanceof ApiError && reason.code === "CART_CHANGED") {
        setChanges((reason.details?.changes as ChangeNotice[] | undefined) ?? []);
      }
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6">
      <SectionHeading
        as="h1"
        eyebrow="Checkout"
        title="Where should it go?"
        description="One short form. We confirm stock and pricing again the moment you place the order."
      />

      <form onSubmit={handleSubmit} className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_0.9fr]" noValidate>
        <div className="space-y-8">
          {error ? (
            <div className="space-y-3">
              <ErrorNotice error={error} />
              {changes && changes.length > 0 ? (
                <Alert tone="warning" title="Your cart changed">
                  <ul className="list-disc space-y-1 pl-4">
                    {changes.map((change) => (
                      <li key={change.productId}>
                        {change.name ? change.name + ": " : ""}
                        {change.message}
                      </li>
                    ))}
                  </ul>
                  <Link to="/cart" className="mt-2 inline-block text-xs font-medium underline underline-offset-4">
                    Review your cart
                  </Link>
                </Alert>
              ) : null}
            </div>
          ) : null}

          <fieldset className="space-y-4">
            <legend className="mb-4 text-[11px] font-medium uppercase tracking-[0.18em] text-muted">Contact</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" htmlFor="customerName" required error={errors.customerName}>
                <input
                  id="customerName"
                  name="customerName"
                  autoComplete="name"
                  value={form.customerName}
                  maxLength={120}
                  onChange={(event) => update("customerName", event.target.value)}
                  className={inputClass}
                  aria-invalid={Boolean(errors.customerName)}
                />
              </Field>
              <Field label="Email" htmlFor="customerEmail" required error={errors.customerEmail} hint="Order receipt goes here.">
                <input
                  id="customerEmail"
                  name="customerEmail"
                  type="email"
                  autoComplete="email"
                  value={form.customerEmail}
                  maxLength={254}
                  onChange={(event) => update("customerEmail", event.target.value)}
                  className={inputClass}
                  aria-invalid={Boolean(errors.customerEmail)}
                />
              </Field>
              <Field label="Contact number" htmlFor="contactNumber" required error={errors.contactNumber}>
                <input
                  id="contactNumber"
                  name="contactNumber"
                  type="tel"
                  autoComplete="tel"
                  value={form.contactNumber}
                  maxLength={40}
                  onChange={(event) => update("contactNumber", event.target.value)}
                  className={inputClass}
                  aria-invalid={Boolean(errors.contactNumber)}
                  placeholder="+63 917 555 0143"
                />
              </Field>
              <div className="hidden sm:block" />
            </div>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-4 text-[11px] font-medium uppercase tracking-[0.18em] text-muted">Delivery</legend>
            <Field label="Full address" htmlFor="deliveryAddress" required error={errors.deliveryAddress}>
              <textarea
                id="deliveryAddress"
                name="deliveryAddress"
                autoComplete="street-address"
                value={form.deliveryAddress}
                maxLength={500}
                onChange={(event) => update("deliveryAddress", event.target.value)}
                className={textareaClass}
                aria-invalid={Boolean(errors.deliveryAddress)}
                placeholder="Unit, street, barangay, city, postal code"
              />
            </Field>
            <Field label="Notes for the courier" htmlFor="notes" error={errors.notes} hint="Optional, up to 500 characters.">
              <textarea
                id="notes"
                name="notes"
                value={form.notes}
                maxLength={500}
                onChange={(event) => update("notes", event.target.value)}
                className={textareaClass}
                placeholder="Gate code, landmark, preferred delivery window"
              />
            </Field>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-3 text-[11px] font-medium uppercase tracking-[0.18em] text-muted">Payment</legend>
            {errors.paymentMethod ? <p className="text-xs text-[#7c3a34]">{errors.paymentMethod}</p> : null}
            <div className="grid gap-3 sm:grid-cols-3">
              {PAYMENT_METHODS.map((method) => (
                <label
                  key={method}
                  className={
                    "cursor-pointer rounded-sm border p-4 transition-colors " +
                    (form.paymentMethod === method
                      ? "border-ink bg-paper-deep"
                      : "border-line bg-surface hover:border-line-strong")
                  }
                >
                  <span className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={method}
                      checked={form.paymentMethod === method}
                      onChange={() => update("paymentMethod", method)}
                      className="mt-0.5 size-3.5 accent-[#17181a]"
                    />
                    <span>
                      <span className="block text-sm font-medium">{method}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">{PAYMENT_COPY[method]}</span>
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="space-y-4 rounded-sm border border-line bg-surface p-6">
            <h2 className="text-xl">Order summary</h2>
            <ul className="divide-y divide-line text-sm">
              {items.map((line) => (
                <li key={line.productId} className="flex items-start justify-between gap-3 py-2.5">
                  <span>
                    <span className="block leading-snug">{line.name}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {line.quantity} × {formatCentavos(line.priceCentavos)}
                    </span>
                  </span>
                  <span className="tabular-nums">{formatCentavos(line.priceCentavos * line.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-line pt-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">{pluralise(itemCount, "piece")}</dt>
                <dd className="tabular-nums">{formatCentavos(subtotalCentavos)}</dd>
              </div>
              <div className="flex items-center justify-between text-base">
                <dt>Total</dt>
                <dd className="font-medium tabular-nums">{formatCentavos(subtotalCentavos)}</dd>
              </div>
            </dl>
            <Button type="submit" size="lg" className="w-full" loading={submitting}>
              Place order
            </Button>
            <p className="text-xs leading-relaxed text-muted">
              Placing the order reserves stock immediately. No online payment is collected in this demo store.
            </p>
            <Link
              to="/cart"
              className="block text-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink"
            >
              Back to cart
            </Link>
          </div>
        </aside>
      </form>
    </div>
  );
}
