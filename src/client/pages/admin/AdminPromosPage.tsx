import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminPromo } from "../../../shared/dto";
import { centavosToInput, parsePesoInputToCentavos } from "../../../shared/money";
import {
  PROMO_KINDS,
  PROMO_MAX_FIXED_CENTAVOS,
  PROMO_MAX_PERCENT,
  PROMO_MAX_REDEMPTIONS_LIMIT,
  PROMO_MIN_SUBTOTAL_MAX_CENTAVOS,
  promoValueLabel,
  type PromoKind,
} from "../../../shared/promo";
import { promoInputSchema } from "../../../shared/schemas";
import {
  AdminPageHeader,
  AdminPageSkeleton,
  Card,
  ConfirmButton,
  LazyListFooter,
  TableShell,
  Td,
  Th,
} from "../../components/admin";
import { Alert, Button, EmptyState, ErrorNotice, Field, inputClass, selectClass } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { formatCentavos, formatDate } from "../../lib/format";
import { useLazyList } from "../../lib/use-lazy-list";

interface FormState {
  code: string;
  description: string;
  kind: PromoKind;
  value: string;
  minSubtotal: string;
  maxRedemptions: string;
  isActive: boolean;
  isPublic: boolean;
}

const EMPTY_FORM: FormState = {
  code: "",
  description: "",
  kind: "percent",
  value: "10",
  minSubtotal: "",
  maxRedemptions: "",
  isActive: true,
  isPublic: true,
};

function centavosToPesosInput(value: number): string {
  return centavosToInput(value).replace(/\.00$/, "");
}

function formFromPromo(promo: AdminPromo): FormState {
  return {
    code: promo.code,
    description: promo.description,
    kind: promo.kind,
    value: promo.kind === "percent" ? String(promo.value) : centavosToPesosInput(promo.value),
    minSubtotal: promo.minSubtotalCentavos > 0 ? centavosToPesosInput(promo.minSubtotalCentavos) : "",
    maxRedemptions: promo.maxRedemptions === null ? "" : String(promo.maxRedemptions),
    isActive: promo.isActive,
    isPublic: promo.isPublic,
  };
}

export default function AdminPromosPage() {
  const [promos, setPromos] = useState<AdminPromo[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"info" | "error">("info");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const lazy = useLazyList(promos ?? [], 12, String(attempt));

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api<{ promos: AdminPromo[] }>("/api/admin/promos", { signal: controller.signal })
      .then((body) => setPromos(body.promos))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [attempt]);

  function report(message: string, tone: "info" | "error" = "info") {
    setNotice(message);
    setNoticeTone(tone);
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors({});
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setEditingId(null);
  }

  function startEdit(promo: AdminPromo) {
    setEditingId(promo.id);
    setForm(formFromPromo(promo));
    setFieldErrors({});
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    const errors: Partial<Record<keyof FormState, string>> = {};

    let value: number | null = null;
    if (form.kind === "percent") {
      const trimmed = form.value.trim();
      const parsedValue = Number(trimmed);
      value = /^\d+$/.test(trimmed) && Number.isSafeInteger(parsedValue) ? parsedValue : null;
      if (value === null || value <= 0) {
        errors.value = "Enter a whole number percentage, e.g. 10.";
      }
    } else {
      value = parsePesoInputToCentavos(form.value);
      if (value === null || value <= 0) {
        errors.value = "Enter an amount in pesos, e.g. 250 or 250.50.";
      }
    }

    let minSubtotalCentavos = 0;
    if (form.minSubtotal.trim()) {
      const parsedMin = parsePesoInputToCentavos(form.minSubtotal);
      if (parsedMin === null) {
        errors.minSubtotal = "The minimum spend must be a peso amount, or left empty.";
      } else {
        minSubtotalCentavos = parsedMin;
      }
    }

    let maxRedemptions: number | null = null;
    if (form.maxRedemptions.trim()) {
      const trimmed = form.maxRedemptions.trim();
      const parsedMax = Number(trimmed);
      if (!/^\d+$/.test(trimmed) || !Number.isSafeInteger(parsedMax) || parsedMax <= 0) {
        errors.maxRedemptions = "The redemption limit must be a whole number, or left empty for unlimited.";
      } else {
        maxRedemptions = parsedMax;
      }
    }

    const parsed = promoInputSchema.safeParse({
      code: form.code.trim(),
      description: form.description.trim(),
      kind: form.kind,
      value: value ?? 0,
      minSubtotalCentavos,
      maxRedemptions,
      isActive: form.isActive,
      isPublic: form.isPublic,
    });
    const fieldForIssue: Record<string, keyof FormState> = {
      code: "code",
      description: "description",
      kind: "kind",
      value: "value",
      minSubtotalCentavos: "minSubtotal",
      maxRedemptions: "maxRedemptions",
    };
    let noticeIssue: string | null = null;
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = fieldForIssue[String(issue.path[0])];
        if (field) {
          if (!errors[field]) {
            errors[field] = issue.message;
          }
        } else {
          noticeIssue ??= issue.message;
        }
      }
    }
    const firstError = Object.values(errors)[0] ?? noticeIssue;
    if (firstError) {
      setFieldErrors(errors);
      report(firstError, "error");
      return;
    }
    if (!parsed.success) {
      report("Check the promo code details.", "error");
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      if (editingId === null) {
        await api("/api/admin/promos", { method: "POST", body: parsed.data });
        report("Promo code created.");
      } else {
        await api("/api/admin/promos/" + editingId, { method: "PATCH", body: parsed.data });
        report("Promo code updated.");
      }
      resetForm();
      refresh();
    } catch (reason: unknown) {
      report(reason instanceof ApiError ? reason.message : "Could not save this promo code.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(promo: AdminPromo) {
    setDeletingId(promo.id);
    try {
      await api("/api/admin/promos/" + promo.id, { method: "DELETE" });
      setPendingDelete(null);
      if (editingId === promo.id) {
        resetForm();
      }
      report("Promo code deleted.");
      refresh();
    } catch (reason: unknown) {
      setPendingDelete(null);
      report(reason instanceof ApiError ? reason.message : "Could not delete this promo code.", "error");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Catalogue"
        title="Promo codes"
        description="Discounts checked by the server at checkout. Public codes appear on the storefront; private codes are shared directly."
      />

      {notice ? (
        <Alert tone={noticeTone}>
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

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg">{editingId === null ? "New promo code" : "Edit promo code"}</h2>
            {editingId === null ? null : (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.12em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
              >
                Cancel editing
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="Code"
              htmlFor="promo-code"
              required
              error={fieldErrors.code}
              hint="3-24 letters, digits, dashes or underscores. Stored upper-case."
            >
              <input
                id="promo-code"
                value={form.code}
                maxLength={24}
                required
                autoComplete="off"
                placeholder="e.g. WELCOME10"
                onChange={(event) => setField("code", event.target.value.toUpperCase())}
                className={inputClass + " font-mono uppercase"}
              />
            </Field>
            <Field label="Kind" htmlFor="promo-kind" required error={fieldErrors.kind}>
              <select
                id="promo-kind"
                value={form.kind}
                onChange={(event) => setField("kind", event.target.value as PromoKind)}
                className={selectClass}
              >
                {PROMO_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {kind === "percent" ? "Percent off the subtotal" : "Fixed amount off the subtotal"}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={form.kind === "percent" ? "Percent off" : "Amount off (PHP)"}
              htmlFor="promo-value"
              required
              error={fieldErrors.value}
              hint={
                form.kind === "percent"
                  ? `Whole number from 1 to ${PROMO_MAX_PERCENT}.`
                  : `Pesos, e.g. 250 or 250.50. Up to ${formatCentavos(PROMO_MAX_FIXED_CENTAVOS)}.`
              }
            >
              <input
                id="promo-value"
                value={form.value}
                inputMode="decimal"
                required
                onChange={(event) => setField("value", event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Minimum spend (PHP)"
              htmlFor="promo-min"
              error={fieldErrors.minSubtotal}
              hint={"Leave empty for no minimum. Up to " + formatCentavos(PROMO_MIN_SUBTOTAL_MAX_CENTAVOS) + "."}
            >
              <input
                id="promo-min"
                value={form.minSubtotal}
                inputMode="decimal"
                placeholder="0"
                onChange={(event) => setField("minSubtotal", event.target.value)}
                className={inputClass}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Description"
                htmlFor="promo-description"
                required
                error={fieldErrors.description}
                hint="Shown to customers when the code applies."
              >
                <input
                  id="promo-description"
                  value={form.description}
                  maxLength={120}
                  required
                  placeholder="e.g. 10% off your first desk order"
                  onChange={(event) => setField("description", event.target.value)}
                  className={inputClass + " sm:max-w-xl"}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field
              label="Redemption limit"
              htmlFor="promo-max"
              error={fieldErrors.maxRedemptions}
              hint={"Leave empty for unlimited. Up to " + PROMO_MAX_REDEMPTIONS_LIMIT.toLocaleString("en-PH") + "."}
            >
              <input
                id="promo-max"
                value={form.maxRedemptions}
                inputMode="numeric"
                placeholder="Unlimited"
                onChange={(event) => setField("maxRedemptions", event.target.value)}
                className={inputClass}
              />
            </Field>
            <label
              htmlFor="promo-active"
              className="flex min-h-11 items-start gap-3 rounded-control border border-line-strong bg-surface px-3.5 py-3 text-sm sm:min-h-0"
            >
              <input
                id="promo-active"
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => setField("isActive", event.target.checked)}
                className="mt-0.5 size-4 accent-ink"
              />
              <span>
                <span className="block font-medium text-ink">Active</span>
                <span className="block text-xs text-muted">Inactive codes are rejected at checkout.</span>
              </span>
            </label>
            <label
              htmlFor="promo-public"
              className="flex min-h-11 items-start gap-3 rounded-control border border-line-strong bg-surface px-3.5 py-3 text-sm sm:min-h-0"
            >
              <input
                id="promo-public"
                type="checkbox"
                checked={form.isPublic}
                onChange={(event) => setField("isPublic", event.target.checked)}
                className="mt-0.5 size-4 accent-ink"
              />
              <span>
                <span className="block font-medium text-ink">Public</span>
                <span className="block text-xs text-muted">List this code on the storefront.</span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={saving} disabled={!form.code.trim() || !form.description.trim()}>
              {editingId === null ? "Create promo code" : "Save changes"}
            </Button>
            {editingId === null ? null : (
              <Button type="button" variant="secondary" onClick={resetForm}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      </Card>

      {error ? (
        <ErrorNotice error={error} onRetry={refresh} />
      ) : promos === null ? (
        <AdminPageSkeleton label="Loading promo codes" />
      ) : promos.length === 0 ? (
        <EmptyState title="No promo codes yet" description="Create the first discount above." />
      ) : (
        <>
          <div className="hidden xl:block">
            <TableShell>
              <thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Offer</Th>
                  <Th>Minimum</Th>
                  <Th align="right">Redeemed</Th>
                  <Th>Status</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {lazy.visible.map((promo) => (
                  <tr key={promo.id} className="transition-colors hover:bg-paper-deep/50">
                    <Td>
                      <span className="block font-mono text-xs font-medium text-ink">{promo.code}</span>
                      <span className="mt-0.5 block max-w-[16rem] truncate text-xs text-muted">
                        {promo.description}
                      </span>
                    </Td>
                    <Td>{promoValueLabel(promo.kind, promo.value)}</Td>
                    <Td>{promo.minSubtotalCentavos > 0 ? formatCentavos(promo.minSubtotalCentavos) : "None"}</Td>
                    <Td align="right">
                      {promo.redemptionCount} / {promo.maxRedemptions === null ? "∞" : promo.maxRedemptions}
                    </Td>
                    <Td>
                      <span
                        className={
                          promo.isActive
                            ? "rounded-pill border border-[#c9dcc3] bg-[#eef4eb] px-2 py-0.5 text-[11px] text-[#3a6335]"
                            : "rounded-pill border border-line bg-paper-deep px-2 py-0.5 text-[11px] text-muted"
                        }
                      >
                        {promo.isActive ? "Active" : "Inactive"}
                      </span>
                      <span className="ml-1 rounded-pill border border-line bg-paper-deep px-2 py-0.5 text-[11px] text-muted">
                        {promo.isPublic ? "Public" : "Private"}
                      </span>
                    </Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => startEdit(promo)}
                          className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 hover:text-ink sm:min-h-0"
                        >
                          Edit
                        </button>
                        <ConfirmButton
                          armed={pendingDelete === promo.id}
                          busy={deletingId === promo.id}
                          onArm={() => setPendingDelete(promo.id)}
                          onCancel={() => setPendingDelete(null)}
                          onConfirm={() => handleDelete(promo)}
                        />
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          </div>

          <ul className="space-y-3 xl:hidden">
            {lazy.visible.map((promo) => (
              <li key={promo.id} className="space-y-3 rounded-surface border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-medium text-ink">{promo.code}</p>
                    <p className="mt-0.5 text-sm text-ink-soft">{promo.description}</p>
                  </div>
                  <span className="shrink-0 rounded-pill border border-line bg-paper-deep px-2 py-0.5 text-[11px] text-muted">
                    {promo.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-muted">Offer</dt>
                    <dd className="text-ink">{promoValueLabel(promo.kind, promo.value)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Minimum</dt>
                    <dd className="text-ink">
                      {promo.minSubtotalCentavos > 0 ? formatCentavos(promo.minSubtotalCentavos) : "None"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Redeemed</dt>
                    <dd className="text-ink">
                      {promo.redemptionCount} / {promo.maxRedemptions === null ? "∞" : promo.maxRedemptions}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Listed</dt>
                    <dd className="text-ink">{promo.isPublic ? "Public" : "Private"}</dd>
                  </div>
                </dl>
                <p className="text-xs text-muted">
                  Created {formatDate(promo.createdAt)} · updated {formatDate(promo.updatedAt)}
                </p>
                <div className="flex flex-wrap items-center gap-4 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={() => startEdit(promo)}
                    className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 hover:text-ink sm:min-h-0"
                  >
                    Edit
                  </button>
                  <ConfirmButton
                    armed={pendingDelete === promo.id}
                    busy={deletingId === promo.id}
                    onArm={() => setPendingDelete(promo.id)}
                    onCancel={() => setPendingDelete(null)}
                    onConfirm={() => handleDelete(promo)}
                  />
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
