import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { PAYMENT_METHODS, type PaymentMethod } from "../../../shared/order-rules";
import type { CartPreview, OrderDetail } from "../../../shared/dto";
import type { PromoQuote } from "../../../shared/promo";
import { COUNTRIES, byCode, countryName } from "../../../shared/countries";
import { phoneError, splitE164, toE164 } from "../../../shared/phone";
import { PhoneField } from "../../components/PhoneField";
import { MapsLink } from "../../components/MapsLink";
import {
  Alert,
  Button,
  ErrorNotice,
  Field,
  inputClass,
  SectionHeading,
  selectClass,
  textareaClass,
} from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { cartLineKey, toCartRequestItem, useCart, type CartSnapshot } from "../../lib/cart";
import { formatCentavos, pluralise } from "../../lib/format";
import { saveLastOrder } from "../../lib/order-handoff";

interface ChangeNotice {
  productId: number;
  variantId?: number | null;
  name?: string;
  issue: string;
  message: string;
}

const ITEM_FIELD_LABELS: Record<string, string> = {
  productId: "product",
  variantId: "option",
  quantity: "quantity",
  seenPriceCentavos: "price",
};

const PAYMENT_COPY: Record<PaymentMethod, string> = {
  "Cash on Delivery": "Pay the courier in cash when the parcel arrives.",
  "E-Wallet": "GCash or Maya. A payment link is sent after confirmation.",
  "Bank Transfer": "BPI, BDO or an international transfer. Details are sent with the confirmation.",
};

const PROMO_PREVIEW_PATH = "/api/store/cart/preview";
const PROMO_EMPTY_INPUT_MESSAGE = "Enter a promo code, or leave the box empty to pay the normal price.";
const PROMO_APPLY_NOT_APPLICABLE_MESSAGE = "That code cannot be applied to this order.";
const PROMO_REVALIDATE_NOT_APPLICABLE_MESSAGE = "That code can no longer be applied to this cart.";
const PROMO_APPLY_FALLBACK_MESSAGE = "We could not check that code. Check your connection and try again.";
const PROMO_REVALIDATION_FALLBACK_MESSAGE =
  "We could not recheck that promo code, so it was removed. Check your connection and try applying it again.";

function promoCheckFailureMessage(reason: unknown, fallback: string): string {
  return reason instanceof ApiError ? reason.message : fallback;
}

function promoSignature(code: string, itemsKey: string): string {
  return code + "|" + itemsKey;
}

function promoPreviewOptions(items: readonly CartSnapshot[], promoCode: string, signal?: AbortSignal) {
  return {
    method: "POST" as const,
    signal,
    body: {
      items: items.map(toCartRequestItem),
      promoCode,
    },
  };
}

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
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [promoQuote, setPromoQuote] = useState<PromoQuote | null>(null);
  const [promoErrorText, setPromoErrorText] = useState<string | null>(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  // Keep the latest cart lines reachable from the promo effect without refetching
  // whenever the array identity changes; itemsKey captures the fields the request uses.
  const cartItemsRef = useRef(items);
  cartItemsRef.current = items;
  const validatedPromoRef = useRef<string | null>(null);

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

  // The server owns every discount calculation. When the cart or the applied code
  // changes, ask it again instead of trusting an old summary.
  const appliedPromoCode = promoQuote?.code ?? null;
  const itemsKey = items.map((line) => cartLineKey(line) + ":" + line.quantity + ":" + line.priceCentavos).join("|");
  useEffect(() => {
    if (!appliedPromoCode) {
      return;
    }
    const signature = promoSignature(appliedPromoCode, itemsKey);
    // applyPromo already validated this exact code against this exact cart.
    if (validatedPromoRef.current === signature) {
      return;
    }
    const promoCode = appliedPromoCode;
    const controller = new AbortController();
    async function revalidatePromo() {
      try {
        const body = await api<CartPreview>(
          PROMO_PREVIEW_PATH,
          promoPreviewOptions(cartItemsRef.current, promoCode, controller.signal),
        );
        if (controller.signal.aborted) return;
        if (body.promo) {
          validatedPromoRef.current = signature;
          setPromoQuote(body.promo);
          setPromoErrorText(null);
        } else {
          validatedPromoRef.current = null;
          setPromoQuote(null);
          setPromoErrorText(body.promoError ?? PROMO_REVALIDATE_NOT_APPLICABLE_MESSAGE);
        }
      } catch (reason: unknown) {
        if (controller.signal.aborted) return;
        validatedPromoRef.current = null;
        setPromoQuote(null);
        setPromoErrorText(promoCheckFailureMessage(reason, PROMO_REVALIDATION_FALLBACK_MESSAGE));
      }
    }
    void revalidatePromo();
    return () => controller.abort();
  }, [itemsKey, appliedPromoCode]);

  async function applyPromo() {
    const raw = promoCodeInput.trim().toUpperCase();
    if (!raw) {
      validatedPromoRef.current = null;
      setPromoQuote(null);
      setPromoErrorText(PROMO_EMPTY_INPUT_MESSAGE);
      return;
    }
    setApplyingPromo(true);
    setPromoErrorText(null);
    try {
      const body = await api<CartPreview>(PROMO_PREVIEW_PATH, promoPreviewOptions(items, raw));
      if (body.promo) {
        validatedPromoRef.current = promoSignature(body.promo.code, itemsKey);
        setPromoQuote(body.promo);
        setPromoCodeInput(body.promo.code);
        setPromoErrorText(null);
      } else {
        validatedPromoRef.current = null;
        setPromoQuote(null);
        setPromoErrorText(body.promoError ?? PROMO_APPLY_NOT_APPLICABLE_MESSAGE);
      }
    } catch (reason: unknown) {
      validatedPromoRef.current = null;
      setPromoQuote(null);
      setPromoErrorText(promoCheckFailureMessage(reason, PROMO_APPLY_FALLBACK_MESSAGE));
    } finally {
      setApplyingPromo(false);
    }
  }

  function removePromo() {
    validatedPromoRef.current = null;
    setPromoQuote(null);
    setPromoCodeInput("");
    setPromoErrorText(null);
  }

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
  // Zod reports item problems as items.<index>.<field>; translate them into readable lines.
  const itemErrors = Object.entries(errors).flatMap(([path, message]) => {
    const match = /^items\.(\d+)\.([A-Za-z]+)$/.exec(path);
    if (!match) return [];
    const index = Number(match[1]);
    const line = items[index];
    const fieldKey = match[2] ?? "";
    const field = ITEM_FIELD_LABELS[fieldKey] ?? fieldKey;
    const label = line ? line.name + (line.variantName ? " – " + line.variantName : "") : "Item " + (index + 1);
    return [line ? label + " (" + field + "): " + message : "Item " + (index + 1) + " (" + field + "): " + message];
  });
  const cartChanged = error instanceof ApiError && error.code === "CART_CHANGED";
  const itemCount = items.reduce((sum, line) => sum + line.quantity, 0);
  const discountCentavos = promoQuote?.discountCentavos ?? 0;
  const totalCentavos = subtotalCentavos - discountCentavos;
  const phoneProblem = national.trim() ? phoneError(byCode(phoneCountry), national) : "Enter a phone number";
  const showPhoneProblem = phoneTouched || attempted ? phoneProblem : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setAttempted(true);
    if (phoneProblem) {
      setError(
        new ApiError(400, {
          error: {
            code: "VALIDATION_FAILED",
            message: phoneProblem,
            details: { fields: [{ path: "contactNumber", message: phoneProblem }] },
          },
        }),
      );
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
          promoCode: promoQuote?.code,
          items: items.map(toCartRequestItem),
        },
      });
      saveLastOrder(body.order);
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

      <form
        id="checkout-form"
        onSubmit={handleSubmit}
        className="mt-8 grid grid-cols-1 gap-10 pb-24 md:grid-cols-[1.4fr_0.9fr] md:gap-8 lg:pb-0"
        noValidate
      >
        <div className="min-w-0 space-y-8">
          {error ? (
            <div className="space-y-3">
              <ErrorNotice error={error} />
              {itemErrors.length > 0 && !cartChanged ? (
                <Alert tone="error" title="Some items could not be ordered">
                  <ul className="list-disc space-y-1 pl-4">
                    {itemErrors.map((message, index) => (
                      <li key={index}>{message}</li>
                    ))}
                  </ul>
                  <Link to="/cart" className="mt-2 inline-block text-xs font-medium underline underline-offset-4">
                    Review your cart
                  </Link>
                </Alert>
              ) : null}
              {cartChanged ? (
                <Alert tone="warning" title="Your cart changed">
                  {changes && changes.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-4">
                      {changes.map((change) => {
                        const matching = items.find(
                          (line) =>
                            line.productId === change.productId &&
                            (line.variantId ?? null) === (change.variantId ?? null),
                        );
                        const variantName = matching?.variantName ?? null;
                        const label = change.name ?? matching?.name ?? "Item";
                        return (
                          <li key={change.productId + ":" + (change.variantId ?? "")}>
                            {label}
                            {variantName ? " – " + variantName : ""}
                            {": "}
                            {change.message}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p>Stock, options or pricing changed since you opened checkout. Review your cart and try again.</p>
                  )}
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
              <Field
                label="Email"
                htmlFor="customerEmail"
                required
                error={errors.customerEmail}
                hint="Order receipt goes here."
              >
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
                <Field
                  label="Phone number"
                  htmlFor="contactNumber"
                  required
                  error={errors.contactNumber ?? showPhoneProblem ?? undefined}
                >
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
            <MapsLink
              address={form.deliveryAddress}
              country={countryName(form.deliveryCountry)}
              label="Find on Google Maps"
            />
            <Field
              label="Notes for the courier"
              htmlFor="notes"
              error={errors.notes}
              hint="Optional, up to 500 characters."
            >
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
            <div className={`grid grid-cols-1 gap-3 ${payments.length > 1 ? "sm:grid-cols-2 xl:grid-cols-3" : ""}`}>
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
              {items.map((line) => {
                const rowKey = cartLineKey(line);
                return (
                  <li key={rowKey} className="flex items-start justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block leading-snug">{line.name}</span>
                      {line.variantName ? (
                        <span className="block text-xs text-muted">Option: {line.variantName}</span>
                      ) : null}
                      {line.bundleItemCount != null && line.bundleItemCount > 0 ? (
                        <span className="block text-xs text-muted">
                          Includes {pluralise(line.bundleItemCount, "item")}
                        </span>
                      ) : null}
                      <span className="text-xs text-muted tabular-nums">
                        {line.quantity} × {formatCentavos(line.priceCentavos)}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">{formatCentavos(line.priceCentavos * line.quantity)}</span>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-line pt-3">
              <label htmlFor="promoCode" className="text-[13px] font-medium text-ink-soft">
                Promo code
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="promoCode"
                  name="promoCode"
                  value={promoCodeInput}
                  onChange={(event) => setPromoCodeInput(event.target.value.toUpperCase())}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void applyPromo();
                    }
                  }}
                  maxLength={24}
                  autoComplete="off"
                  placeholder="e.g. WELCOME10"
                  aria-invalid={Boolean(promoErrorText)}
                  aria-describedby={promoErrorText ? "promo-error" : undefined}
                  className={inputClass + " min-w-0 flex-1 uppercase"}
                />
                {promoQuote ? (
                  <Button type="button" variant="secondary" onClick={removePromo}>
                    Remove
                  </Button>
                ) : (
                  <Button type="button" variant="secondary" onClick={applyPromo} loading={applyingPromo}>
                    Apply
                  </Button>
                )}
              </div>
              {promoErrorText ? (
                <p id="promo-error" className="mt-1.5 text-xs text-[#7c3a34]" role="alert">
                  {promoErrorText}
                </p>
              ) : null}
              {promoQuote ? (
                <p className="mt-1.5 text-xs leading-relaxed text-[#3f6b52]">
                  {promoQuote.code} applied — {promoQuote.description}. You save{" "}
                  {formatCentavos(promoQuote.discountCentavos)}.
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-muted">
                  One code per order.{" "}
                  <Link to="/" className="underline underline-offset-4 hover:text-ink">
                    See current codes
                  </Link>
                  .
                </p>
              )}
            </div>
            <dl className="space-y-2 border-t border-line pt-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted">{pluralise(itemCount, "piece")}</dt>
                <dd className="tabular-nums">{formatCentavos(subtotalCentavos)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Ship to</dt>
                <dd>{byCode(form.deliveryCountry).name}</dd>
              </div>
              {promoQuote ? (
                <div className="flex items-center justify-between">
                  <dt className="text-muted">Promo {promoQuote.code}</dt>
                  <dd className="tabular-nums text-[#3f6b52]">− {formatCentavos(discountCentavos)}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between text-base">
                <dt>Total</dt>
                <dd className="font-medium tabular-nums">{formatCentavos(totalCentavos)}</dd>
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
            <p className="text-xs leading-relaxed text-muted">
              By placing this order you agree to our{" "}
              <Link to="/terms" className="underline underline-offset-4 hover:text-ink">
                Terms & Conditions
              </Link>
              .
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
            <p className="text-base font-medium tabular-nums">{formatCentavos(totalCentavos)}</p>
            {promoQuote ? (
              <p className="text-[11px] text-[#3f6b52]">
                Promo {promoQuote.code} − {formatCentavos(discountCentavos)}
              </p>
            ) : null}
          </div>
          <Button type="submit" form="checkout-form" size="lg" className="flex-1" loading={submitting}>
            Place order
          </Button>
        </div>
      </div>
    </div>
  );
}
