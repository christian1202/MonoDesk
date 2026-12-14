import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { PAYMENT_METHODS, type PaymentMethod } from "../../../shared/order-rules";
import type { OrderDetail } from "../../../shared/dto";
import { COUNTRIES, byCode } from "../../../shared/countries";
import { phoneError, splitE164, toE164 } from "../../../shared/phone";
import { PhoneField } from "../../components/PhoneField";
import { Alert, Button, ErrorNotice, Field, inputClass, SectionHeading, selectClass, textareaClass } from "../../components/ui";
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
  "Bank Transfer": "BPI, BDO or an international transfer. Details are sent with the confirmation.",
};

/** Cash and e-wallets are domestic rails, so an international delivery only offers transfer. */
function paymentsFor(country: string): PaymentMethod[] {
  return country === "PH" ? [...PAYMENT_METHODS] : PAYMENT_METHODS.filter((method) => method === "Bank Transfer");
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const { items, subtotalCentavos, clear } = useCart();
  const { user } = useAuth();
  const saved = splitE164(user?.contactNumber);

  const [form, setForm] = useState({
    customerName: user?.name ?? "",
    customerEmail: user?.email ?? "",
    deliveryCountry: user?.deliveryCountry ?? "PH",
    deliveryAddress: user?.deliveryAddress ?? "",
    paymentMethod: "Cash on Delivery" as PaymentMethod,
    notes: "",
  });
  const [national, setNational] = useState(saved.national);
  const [phoneCountry, setPhoneCountry] = useState(saved.country.code);
  // The dial code follows the delivery country until the visitor deliberately changes it.
  const dialTouched = useRef(Boolean(user?.contactNumber));
  const [submitting, setSubmitting] = useState(false);
  // A field that has never been visited should not scold the visitor on load.
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [changes, setChanges] = useState<ChangeNotice[] | null>(null);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!user) return;
    setForm((current) => ({
      ...current,
      customerName: current.customerName || user.name,
      customerEmail: current.customerEmail || user.email,
      deliveryCountry: user.deliveryCountry ?? current.deliveryCountry,
      deliveryAddress: current.deliveryAddress || (user.deliveryAddress ?? ""),
    }));
    if (user.contactNumber && !dialTouched.current) {
      const parsed = splitE164(user.contactNumber);
      setNational((current) => current || parsed.national);
      setPhoneCountry(parsed.country.code);
    }
  }, [user]);

  const payments = paymentsFor(form.deliveryCountry);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function changeCountry(code: string) {
    update("deliveryCountry", code);
    if (!dialTouched.current) setPhoneCountry(code);
    const allowed = paymentsFor(code);
    if (!allowed.includes(form.paymentMethod)) {
      update("paymentMethod", allowed[0] ?? "Bank Transfer");
    }
  }

  if (items.length === 0 && !submittedRef.current) {
    return <Navigate to="/cart" replace />;
  }

  const errors = fieldErrors(error);
  const itemCount = items.reduce((sum, line) => sum + line.quantity, 0);
  const phoneProblem = national.trim() ? phoneError(byCode(phoneCountry), national) : "Enter a phone number";
  const showPhoneProblem = phoneTouched || attempted ? phoneProblem : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setAttempted(true);
    if (phoneProblem) {
      setError(new ApiError(400, { error: { code: "VALIDATION_FAILED", message: phoneProblem, details: { fields: [{ path: "contactNumber", message: phoneProblem }] } } }));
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
          contactNumber: toE164(byCode(phoneCountry).dial, national),
          deliveryCountry: form.deliveryCountry,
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
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-12">
      <SectionHeading
        as="h1"
        eyebrow="Checkout"
        title="Where should it go?"
        description="We ship worldwide. We confirm stock and pricing again the moment you place the order."
      />

      <form id="checkout-form" onSubmit={handleSubmit} className="mt-8 grid grid-cols-1 gap-10 pb-24 md:grid-cols-[1.4fr_0.9fr] md:gap-8 lg:pb-0" noValidate>
        <div className="min-w-0 space-y-8">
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
              <div className="sm:col-span-2">
                <Field label="Phone number" htmlFor="contactNumber" required error={errors.contactNumber ?? showPhoneProblem ?? undefined}>
                  <PhoneField
                    countryCode={phoneCountry}
                    onCountryCodeChange={(code) => {
                      dialTouched.current = true;
                      setPhoneCountry(code);
                    }}
                    national={national}
                    onNationalChange={setNational}
                    onBlur={() => setPhoneTouched(true)}
                    error={errors.contactNumber ?? showPhoneProblem ?? undefined}
                  />
                </Field>
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-4 text-[11px] font-medium uppercase tracking-[0.18em] text-muted">Delivery</legend>
            <Field label="Country" htmlFor="deliveryCountry" required error={errors.deliveryCountry}>
              <select
                id="deliveryCountry"
                name="deliveryCountry"
                autoComplete="country"
                className={selectClass}
                value={form.deliveryCountry}
                onChange={(event) => changeCountry(event.target.value)}
              >
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Full address"
              htmlFor="deliveryAddress"
              required
              error={errors.deliveryAddress}
              hint="We print this on the parcel, so include the postal code."
            >
              <textarea
                id="deliveryAddress"
                name="deliveryAddress"
                autoComplete="street-address"
                value={form.deliveryAddress}
                maxLength={500}
                onChange={(event) => update("deliveryAddress", event.target.value)}
                className={textareaClass}
                aria-invalid={Boolean(errors.deliveryAddress)}
                placeholder="Street address, city, state or province, postal code"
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
            <div className={`grid grid-cols-1 gap-3 ${payments.length > 1 ? "sm:grid-cols-3" : ""}`}>
              {payments.map((method) => (
                <label
                  key={method}
                  className={
                    "cursor-pointer rounded-control border p-4 transition-colors " +
                    (form.paymentMethod === method
                      ? "border-ink bg-accent-soft"
                      : "border-line-strong bg-surface hover:border-ink/40")
                  }
                >
                  <span className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={method}
                      checked={form.paymentMethod === method}
                      onChange={() => update("paymentMethod", method)}
                      className="mt-0.5 size-4 accent-[#17181a]"
                    />
                    <span>
                      <span className="block text-sm font-medium">{method}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">{PAYMENT_COPY[method]}</span>
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {form.deliveryCountry !== "PH" ? (
              <p className="text-xs leading-relaxed text-muted">
                International orders are paid by bank transfer; we send the details with the order confirmation.
              </p>
            ) : null}
          </fieldset>
        </div>

        <aside className="min-w-0 md:sticky md:top-[5.5rem] md:self-start">
          <div className="space-y-4 rounded-panel border border-line bg-surface p-5 sm:p-6">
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
              <div className="flex items-center justify-between">
                <dt className="text-muted">Ship to</dt>
                <dd>{byCode(form.deliveryCountry).name}</dd>
              </div>
              <div className="flex items-center justify-between text-base">
                <dt>Total</dt>
                <dd className="font-medium tabular-nums">{formatCentavos(subtotalCentavos)}</dd>
              </div>
            </dl>
            {/* A wrapper, not a display utility on the button: the button owns "inline-flex". */}
            <div className="hidden lg:block">
              <Button type="submit" size="lg" className="w-full" loading={submitting}>
                Place order
              </Button>
            </div>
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

      {/* Phones get the action where the thumb already is, instead of scrolling to the summary. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 lg:hidden">
        <div className="mx-auto flex max-w-[1200px] items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted">Total</p>
            <p className="text-base font-medium tabular-nums">{formatCentavos(subtotalCentavos)}</p>
          </div>
          <Button type="submit" form="checkout-form" size="lg" className="flex-1" loading={submitting}>
            Place order
          </Button>
        </div>
      </div>
    </div>
  );
}
