import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import type { AdminCategory, AdminProduct, AdminProductStatusFilter } from "@/shared/dto";
import { CART_MAX_QUANTITY_PER_LINE, LOW_STOCK_THRESHOLD } from "@/shared/order-rules";
import {
  BUNDLE_ITEMS_MAX,
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  PRODUCT_IMAGES_MAX,
  PRODUCT_NAME_MAX_LENGTH,
  PRODUCT_VARIANTS_MAX,
  VARIANT_ATTRIBUTE_MAX_LENGTH,
  VARIANT_NAME_MAX_LENGTH,
  VARIANT_SKU_MAX_LENGTH,
} from "@/shared/schemas";
import { AdminPageHeader, AdminPageSkeleton, Card, ConfirmButton, TableShell, Td, Th } from "../../components/admin";
import {
  Alert,
  Button,
  EmptyState,
  ErrorNotice,
  Field,
  cx,
  inputClass,
  selectClass,
  textareaClass,
} from "../../components/ui";
import {
  adminListExportUrl,
  adminListFetchUrl,
  adminListRange,
  goToAdminListPage,
  useDebouncedAdminSearch,
} from "../../lib/admin-list";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { formatCentavos, formatDateTime, pluralise } from "../../lib/format";
import {
  addBundleItemToForm,
  addVariantToForm,
  buildProductPayload,
  createEmptyProductForm,
  createProductFormFromAdminProduct,
  resolveDisplayedStock,
  splitImageLines,
  validateProductForm,
  type ProductFormState,
  type VariantFormState,
} from "./product-form";

interface AdminProductsResponse {
  products: AdminProduct[];
  categories: AdminCategory[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface ProductOption {
  id: number;
  name: string;
  priceCentavos: number;
  stock: number;
  imageUrl: string;
}

function productTypeLabel(product: Pick<AdminProduct, "isBundle" | "hasVariants">): string {
  if (product.isBundle) {
    return "Bundle";
  }
  return product.hasVariants ? "Variants" : "Single";
}

function productTypeClass(product: Pick<AdminProduct, "isBundle" | "hasVariants">): string {
  if (product.isBundle) {
    return "border-[#e2d2b2] bg-[#f5eddd] text-[#7a5a20]";
  }
  return product.hasVariants
    ? "border-[#cbd9e4] bg-[#eaf0f5] text-[#3c5a71]"
    : "border-line-strong bg-paper-deep text-muted";
}

const EXPORT_LINK_CLASS =
  "inline-flex h-11 min-h-11 items-center justify-center rounded-control border border-line-strong bg-surface px-3.5 text-xs font-medium tracking-wide text-ink transition-[background-color,border-color,color] duration-150 hover:border-ink/40 hover:bg-paper-deep sm:h-10 sm:min-h-10";

export default function AdminProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [status, setStatus] = useState<AdminProductStatusFilter>("all");
  const [categoryId, setCategoryId] = useState("");
  const [lowStock, setLowStock] = useState(() => {
    const value = searchParams.get("lowStock");
    return value === "1" || value === "true";
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ProductFormState>(() => createEmptyProductForm());
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deactivateOffer, setDeactivateOffer] = useState<AdminProduct | null>(null);

  const [componentOptions, setComponentOptions] = useState<ProductOption[] | null>(null);
  const [componentOptionsError, setComponentOptionsError] = useState<unknown>(null);
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const [bundlePickerValue, setBundlePickerValue] = useState("");

  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useDebouncedAdminSearch(search, query, (next) => {
    setQuery(next);
    setPage(1);
  });

  const filters = useMemo(() => ({ q: query, status, categoryId, lowStock }), [query, status, categoryId, lowStock]);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api<AdminProductsResponse>(adminListFetchUrl("/api/admin/products", filters, page), {
      signal: controller.signal,
    })
      .then((body) => {
        setProducts(body.products);
        setCategories(body.categories);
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
  }, [filters, page, attempt]);

  useEffect(() => {
    if (!formOpen || !form.isBundle || componentOptions !== null) {
      return;
    }
    const controller = new AbortController();
    setComponentOptionsError(null);
    api<{ products: ProductOption[] }>("/api/admin/product-options", { signal: controller.signal })
      .then((body) => setComponentOptions(body.products))
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setComponentOptionsError(reason);
        }
      });
    return () => controller.abort();
  }, [formOpen, form.isBundle, componentOptions, optionsAttempt]);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);

  const openCreate = useCallback(() => {
    setEditingId(null);
    setForm(createEmptyProductForm(categories[0] ? String(categories[0].id) : ""));
    setClientErrors({});
    setSaveError(null);
    setBundlePickerValue("");
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [categories]);

  const openEdit = useCallback((product: AdminProduct) => {
    setEditingId(product.id);
    setForm(createProductFormFromAdminProduct(product));
    setClientErrors({});
    setSaveError(null);
    setBundlePickerValue("");
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  function updateForm(updater: (current: ProductFormState) => ProductFormState) {
    setForm(updater);
    setClientErrors({});
    setSaveError(null);
  }

  function setIsBundle(checked: boolean) {
    updateForm((current) => ({ ...current, isBundle: checked }));
    setBundlePickerValue("");
  }

  function addVariant() {
    updateForm(addVariantToForm);
  }

  function updateVariant(index: number, patch: Partial<VariantFormState>) {
    updateForm((current) => ({
      ...current,
      variants: current.variants.map((variant, variantIndex) =>
        variantIndex === index ? { ...variant, ...patch } : variant,
      ),
    }));
  }

  function removeVariant(index: number) {
    updateForm((current) => ({
      ...current,
      variants: current.variants.filter((_, variantIndex) => variantIndex !== index),
    }));
  }

  function addBundleItem() {
    const productId = Number.parseInt(bundlePickerValue, 10);
    if (!Number.isInteger(productId) || productId <= 0) {
      return;
    }
    updateForm((current) => addBundleItemToForm(current, productId));
    setBundlePickerValue("");
  }

  function updateBundleQuantity(index: number, quantity: string) {
    updateForm((current) => ({
      ...current,
      bundleItems: current.bundleItems.map((item, itemIndex) => (itemIndex === index ? { ...item, quantity } : item)),
    }));
  }

  function removeBundleItem(index: number) {
    updateForm((current) => ({
      ...current,
      bundleItems: current.bundleItems.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function handleLowStockChange(checked: boolean) {
    setLowStock(checked);
    setPage(1);
    const params = new URLSearchParams(searchParams);
    if (checked) {
      params.set("lowStock", "1");
    } else {
      params.delete("lowStock");
    }
    setSearchParams(params, { replace: true });
  }

  function goToPage(next: number) {
    goToAdminListPage(next, page, totalPages, setPage);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setClientErrors({});

    const errors = validateProductForm(form);
    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      return;
    }

    const payload = buildProductPayload(form);
    setSaving(true);
    setSaveError(null);
    try {
      if (editingId === null) {
        await api("/api/admin/products", { method: "POST", body: payload });
        setNotice("Product created.");
      } else {
        await api("/api/admin/products/" + editingId, { method: "PATCH", body: payload });
        setNotice("Product updated.");
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(createEmptyProductForm());
      setBundlePickerValue("");
      setComponentOptions(null);
      refresh();
    } catch (reason: unknown) {
      setSaveError(reason);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(product: AdminProduct) {
    setNotice(null);
    setDeactivateOffer(null);
    try {
      await api("/api/admin/products/" + product.id, { method: "PATCH", body: { isActive: !product.isActive } });
      setComponentOptions(null);
      refresh();
    } catch (reason: unknown) {
      setNotice(reason instanceof ApiError ? reason.message : "Could not change visibility.");
    }
  }

  async function handleDelete(product: AdminProduct) {
    setDeletingId(product.id);
    setNotice(null);
    setDeactivateOffer(null);
    try {
      await api("/api/admin/products/" + product.id, { method: "DELETE" });
      setPendingDelete(null);
      setNotice(product.name + " deleted.");
      setComponentOptions(null);
      refresh();
    } catch (reason: unknown) {
      setPendingDelete(null);
      if (reason instanceof ApiError && reason.code === "PRODUCT_REFERENCED") {
        if (product.isActive) {
          setNotice(null);
          setDeactivateOffer(product);
        } else {
          setDeactivateOffer(null);
          setNotice(reason.message + " It is already hidden from the storefront, so its order history stays intact.");
        }
      } else {
        setDeactivateOffer(null);
        setNotice(reason instanceof ApiError ? reason.message : "Could not delete this product.");
      }
    } finally {
      setDeletingId(null);
    }
  }

  const formErrors = fieldErrors(saveError);
  const errors: Record<string, string> = { ...formErrors, ...clientErrors };
  const generalSaveError =
    saveError && Object.keys(formErrors).length === 0
      ? saveError instanceof ApiError
        ? saveError.message
        : saveError instanceof Error
          ? saveError.message
          : "Could not save this product."
      : null;

  const categoriesById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);

  const selectedBundleIds = new Set(form.bundleItems.map((item) => item.productId));
  const availableBundleOptions = (componentOptions ?? []).filter((option) => !selectedBundleIds.has(option.id));
  const componentById = new Map((componentOptions ?? []).map((option) => [option.id, option]));

  const resolvedStock = resolveDisplayedStock(form);
  const derivedStock = form.isBundle || form.variants.length > 0 ? (resolvedStock ?? 0) : null;
  const stockDisplay = derivedStock !== null ? String(derivedStock) : form.stock;

  const exportHref = adminListExportUrl("/api/admin/products/export", filters);
  const { from, to } = adminListRange(total, page);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Catalogue"
        title="Products"
        description="Editing a product updates the storefront immediately; prices and names already sold stay frozen on the order."
        action={<Button onClick={openCreate}>{formOpen && editingId === null ? "Editing new" : "New product"}</Button>}
      />

      {deactivateOffer ? (
        <Alert tone="warning" title="This product is on existing orders">
          <p>
            {deactivateOffer.name} cannot be deleted without breaking order history. Keep the record and mark it
            inactive instead so it disappears from the storefront while orders keep their snapshot.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              onClick={() => {
                const product = deactivateOffer;
                setDeactivateOffer(null);
                if (product.isActive) {
                  void toggleActive(product);
                }
              }}
            >
              Mark inactive instead
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDeactivateOffer(null)}>
              Dismiss
            </Button>
          </div>
        </Alert>
      ) : null}

      {notice ? <Alert tone="info">{notice}</Alert> : null}

      {formOpen ? (
        <Card className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl">{editingId === null ? "New product" : "Edit product"}</h2>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setSaveError(null);
              }}
              className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
            >
              Close
            </button>
          </div>

          {generalSaveError ? <Alert tone="error">{generalSaveError}</Alert> : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="name" required error={errors.name}>
                <input
                  id="name"
                  value={form.name}
                  maxLength={PRODUCT_NAME_MAX_LENGTH}
                  onChange={(event) => updateForm((current) => ({ ...current, name: event.target.value }))}
                  className={inputClass}
                />
              </Field>
              <Field label="Category" htmlFor="categoryId" required error={errors.categoryId}>
                <select
                  id="categoryId"
                  value={form.categoryId}
                  onChange={(event) => updateForm((current) => ({ ...current, categoryId: event.target.value }))}
                  className={selectClass}
                >
                  <option value="">Choose a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field label="Description" htmlFor="description" required error={errors.description}>
              <textarea
                id="description"
                value={form.description}
                maxLength={PRODUCT_DESCRIPTION_MAX_LENGTH}
                onChange={(event) => updateForm((current) => ({ ...current, description: event.target.value }))}
                className={textareaClass}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field
                label="Price (PHP)"
                htmlFor="price"
                required
                error={errors.priceCentavos}
                hint="Centavos are handled for you."
              >
                <input
                  id="price"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(event) => updateForm((current) => ({ ...current, price: event.target.value }))}
                  className={inputClass}
                  placeholder="1250.00"
                />
              </Field>
              <Field
                label="Stock"
                htmlFor="stock"
                required
                error={errors.stock}
                hint={
                  derivedStock !== null
                    ? form.isBundle
                      ? "Bundles derive stock from their components."
                      : "Sum of active variant stock."
                    : undefined
                }
              >
                <input
                  id="stock"
                  type="number"
                  min={0}
                  value={stockDisplay}
                  disabled={derivedStock !== null}
                  onChange={(event) => updateForm((current) => ({ ...current, stock: event.target.value }))}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Images"
                htmlFor="images"
                required
                error={errors.images}
                hint={`One local /images/ path or https URL per line. The first line is the cover; up to ${PRODUCT_IMAGES_MAX}.`}
              >
                <textarea
                  id="images"
                  value={form.images}
                  rows={4}
                  onChange={(event) => updateForm((current) => ({ ...current, images: event.target.value }))}
                  className={textareaClass}
                  placeholder={
                    "/images/products/example-1.webp\n/images/products/example-2.webp\n/images/products/example-3.webp"
                  }
                />
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2 text-sm">
                <input
                  id="isBundle"
                  type="checkbox"
                  checked={form.isBundle}
                  onChange={(event) => setIsBundle(event.target.checked)}
                  className="size-4 accent-[#17181a]"
                />
                Bundle product
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => updateForm((current) => ({ ...current, isActive: event.target.checked }))}
                  className="size-4 accent-[#17181a]"
                />
                Visible on the storefront
              </label>
              {splitImageLines(form.images)[0]?.startsWith("/images/") ||
              splitImageLines(form.images)[0]?.startsWith("https://") ? (
                <img
                  src={splitImageLines(form.images)[0]}
                  alt=""
                  width={112}
                  height={84}
                  className="h-16 w-24 rounded-surface border border-line bg-paper-deep object-cover"
                />
              ) : null}
            </div>
            {form.isBundle ? (
              <section className="space-y-3 border-t border-line pt-4" aria-labelledby="bundle-heading">
                <div>
                  <h3 id="bundle-heading" className="text-base font-medium">
                    Bundle components
                  </h3>
                  <p className="text-xs text-muted">
                    Pick the active single-SKU products this bundle ships with. Bundle stock is derived from its
                    components at checkout.
                  </p>
                </div>
                {errors.bundleItems ? <Alert tone="error">{errors.bundleItems}</Alert> : null}
                {componentOptionsError ? (
                  <ErrorNotice
                    error={componentOptionsError}
                    onRetry={() => {
                      setComponentOptionsError(null);
                      setOptionsAttempt((value) => value + 1);
                    }}
                  />
                ) : componentOptions === null ? (
                  <p className="text-xs text-muted" role="status">
                    Loading component products…
                  </p>
                ) : (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[220px] flex-1">
                      <label htmlFor="bundle-component" className="mb-1.5 block text-[13px] font-medium text-ink-soft">
                        Component product
                      </label>
                      <select
                        id="bundle-component"
                        value={bundlePickerValue}
                        onChange={(event) => setBundlePickerValue(event.target.value)}
                        className={selectClass}
                        disabled={availableBundleOptions.length === 0}
                      >
                        <option value="">
                          {availableBundleOptions.length === 0 ? "No more products available" : "Choose a product"}
                        </option>
                        {availableBundleOptions.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.name} — {formatCentavos(option.priceCentavos)} · stock {option.stock}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={addBundleItem}
                      disabled={!bundlePickerValue || form.bundleItems.length >= BUNDLE_ITEMS_MAX}
                    >
                      Add component
                    </Button>
                  </div>
                )}
                {form.bundleItems.length === 0 ? (
                  <p className="rounded-surface border border-dashed border-line-strong bg-paper-deep px-4 py-5 text-center text-xs text-muted">
                    No components yet. Add at least one product to this bundle.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {form.bundleItems.map((item, index) => {
                      const option = componentById.get(item.productId);
                      const name = option?.name ?? "Product #" + item.productId;
                      return (
                        <li
                          key={item.productId}
                          className="flex flex-wrap items-center gap-3 rounded-surface border border-line bg-paper/40 p-3 sm:p-4"
                        >
                          {option?.imageUrl ? (
                            <img
                              src={option.imageUrl}
                              alt=""
                              width={64}
                              height={48}
                              loading="lazy"
                              className="h-12 w-16 shrink-0 rounded-surface border border-line bg-paper-deep object-cover"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{name}</p>
                            <p className="text-xs text-muted tabular-nums">
                              {option
                                ? formatCentavos(option.priceCentavos) + " · stock " + option.stock
                                : "Not in the active component list"}
                            </p>
                            {errors["bundleItems." + index + ".productId"] ? (
                              <p className="mt-1 text-xs text-[#7c3a34]" role="alert">
                                {errors["bundleItems." + index + ".productId"]}
                              </p>
                            ) : null}
                          </div>
                          <div className="w-28">
                            <label
                              htmlFor={"bundle-" + index + "-quantity"}
                              className="mb-1 block text-[11px] uppercase tracking-[0.1em] text-muted"
                            >
                              Quantity
                            </label>
                            <input
                              id={"bundle-" + index + "-quantity"}
                              type="number"
                              min={1}
                              max={CART_MAX_QUANTITY_PER_LINE}
                              value={item.quantity}
                              onChange={(event) => updateBundleQuantity(index, event.target.value)}
                              className={inputClass}
                              aria-label={"Quantity for " + name}
                            />
                            {errors["bundleItems." + index + ".quantity"] ? (
                              <p className="mt-1 text-xs text-[#7c3a34]" role="alert">
                                {errors["bundleItems." + index + ".quantity"]}
                              </p>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeBundleItem(index)}
                            aria-label={"Remove " + name}
                            className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-[#7c3a34] underline underline-offset-4 hover:text-[#5e2b26] sm:min-h-0"
                          >
                            Remove
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ) : (
              <section className="space-y-3 border-t border-line pt-4" aria-labelledby="variants-heading">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 id="variants-heading" className="text-base font-medium">
                      Variants
                    </h3>
                    <p className="text-xs text-muted">
                      Optional. Leave empty for a single-SKU product. Product stock is the sum of active variant stock.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={addVariant}
                    disabled={form.variants.length >= PRODUCT_VARIANTS_MAX}
                  >
                    Add variant
                  </Button>
                </div>
                {errors.variants ? <Alert tone="error">{errors.variants}</Alert> : null}
                {form.variants.length === 0 ? (
                  <p className="rounded-surface border border-dashed border-line-strong bg-paper-deep px-4 py-5 text-center text-xs text-muted">
                    No variants. This product is sold as a single SKU.
                  </p>
                ) : (
                  <ul className="space-y-4">
                    {form.variants.map((variant, index) => (
                      <li key={variant.key} className="space-y-3 rounded-surface border border-line bg-paper/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">
                            Variant {index + 1}
                            {variant.id !== undefined ? " · existing" : ""}
                          </p>
                          <button
                            type="button"
                            onClick={() => removeVariant(index)}
                            aria-label={"Remove variant " + (index + 1)}
                            className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-[#7c3a34] underline underline-offset-4 hover:text-[#5e2b26] sm:min-h-0"
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <Field
                            label="Variant name"
                            htmlFor={"variant-" + index + "-name"}
                            required
                            error={errors["variants." + index + ".name"]}
                          >
                            <input
                              id={"variant-" + index + "-name"}
                              value={variant.name}
                              maxLength={VARIANT_NAME_MAX_LENGTH}
                              onChange={(event) => updateVariant(index, { name: event.target.value })}
                              className={inputClass}
                              placeholder="e.g. Brushed Brass"
                            />
                          </Field>
                          <Field
                            label="Price (PHP)"
                            htmlFor={"variant-" + index + "-price"}
                            required
                            error={errors["variants." + index + ".priceCentavos"]}
                          >
                            <input
                              id={"variant-" + index + "-price"}
                              inputMode="decimal"
                              value={variant.price}
                              onChange={(event) => updateVariant(index, { price: event.target.value })}
                              className={inputClass}
                              placeholder="1250.00"
                            />
                          </Field>
                          <Field
                            label="Stock"
                            htmlFor={"variant-" + index + "-stock"}
                            required
                            error={errors["variants." + index + ".stock"]}
                          >
                            <input
                              id={"variant-" + index + "-stock"}
                              type="number"
                              min={0}
                              value={variant.stock}
                              onChange={(event) => updateVariant(index, { stock: event.target.value })}
                              className={inputClass}
                            />
                          </Field>
                          <div className="flex items-end pb-1">
                            <label
                              htmlFor={"variant-" + index + "-active"}
                              className="flex min-h-11 items-center gap-2 text-sm sm:min-h-10"
                            >
                              <input
                                id={"variant-" + index + "-active"}
                                type="checkbox"
                                checked={variant.isActive}
                                onChange={(event) => updateVariant(index, { isActive: event.target.checked })}
                                className="size-4 accent-[#17181a]"
                              />
                              Active option
                            </label>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                          <Field
                            label="Finish"
                            htmlFor={"variant-" + index + "-finish"}
                            error={errors["variants." + index + ".finish"]}
                          >
                            <input
                              id={"variant-" + index + "-finish"}
                              value={variant.finish}
                              maxLength={VARIANT_ATTRIBUTE_MAX_LENGTH}
                              onChange={(event) => updateVariant(index, { finish: event.target.value })}
                              className={inputClass}
                            />
                          </Field>
                          <Field
                            label="Color"
                            htmlFor={"variant-" + index + "-color"}
                            error={errors["variants." + index + ".color"]}
                          >
                            <input
                              id={"variant-" + index + "-color"}
                              value={variant.color}
                              maxLength={VARIANT_ATTRIBUTE_MAX_LENGTH}
                              onChange={(event) => updateVariant(index, { color: event.target.value })}
                              className={inputClass}
                            />
                          </Field>
                          <Field
                            label="Material"
                            htmlFor={"variant-" + index + "-material"}
                            error={errors["variants." + index + ".material"]}
                          >
                            <input
                              id={"variant-" + index + "-material"}
                              value={variant.material}
                              maxLength={VARIANT_ATTRIBUTE_MAX_LENGTH}
                              onChange={(event) => updateVariant(index, { material: event.target.value })}
                              className={inputClass}
                            />
                          </Field>
                          <Field
                            label="SKU"
                            htmlFor={"variant-" + index + "-sku"}
                            error={errors["variants." + index + ".sku"]}
                          >
                            <input
                              id={"variant-" + index + "-sku"}
                              value={variant.sku}
                              maxLength={VARIANT_SKU_MAX_LENGTH}
                              onChange={(event) => updateVariant(index, { sku: event.target.value })}
                              className={inputClass}
                            />
                          </Field>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <div className="flex flex-wrap gap-3 border-t border-line pt-4">
              <Button type="submit" loading={saving}>
                {editingId === null ? "Create product" : "Save changes"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setFormOpen(false);
                  setSaveError(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name or category"
          aria-label="Search products"
          className="h-11 w-full max-w-xs rounded-control border border-line-strong bg-surface px-3 text-base outline-none focus:border-accent sm:h-10 sm:text-sm"
        />
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as AdminProductStatusFilter);
            setPage(1);
          }}
          aria-label="Filter by product status"
          className="h-11 rounded-control border border-line-strong bg-surface px-2 text-base sm:h-10 sm:text-sm"
        >
          <option value="all">All products</option>
          <option value="active">Visible</option>
          <option value="inactive">Hidden</option>
          <option value="out_of_stock">Out of Stock</option>
        </select>
        <select
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value);
            setPage(1);
          }}
          aria-label="Filter by category"
          className="h-11 rounded-control border border-line-strong bg-surface px-2 text-base sm:h-10 sm:text-sm"
        >
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-surface px-3 text-xs text-ink-soft sm:min-h-10">
          <input
            type="checkbox"
            checked={lowStock}
            onChange={(event) => handleLowStockChange(event.target.checked)}
            className="size-4 accent-[#17181a]"
          />
          Low stock only (≤ {LOW_STOCK_THRESHOLD})
        </label>
        <p className="text-xs text-muted" aria-live="polite">
          {products === null ? "Loading" : pluralise(total, "product")}
        </p>
        <a href={exportHref} download className={EXPORT_LINK_CLASS + " sm:ml-auto"}>
          Export CSV
        </a>
      </div>

      {error ? (
        <ErrorNotice error={error} onRetry={refresh} />
      ) : products === null ? (
        <AdminPageSkeleton label="Loading products" />
      ) : products.length === 0 ? (
        <EmptyState
          title="No products match"
          description="Try a different search, or create the first product in this shelf."
          action={<Button onClick={openCreate}>New product</Button>}
        />
      ) : (
        <>
          <div className="hidden xl:block">
            <TableShell>
              <thead>
                <tr>
                  <Th>Product</Th>
                  <Th>Type</Th>
                  <Th>Category</Th>
                  <Th align="right">Price</Th>
                  <Th align="right">Stock</Th>
                  <Th>Visibility</Th>
                  <Th align="right">Updated</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="transition-colors hover:bg-paper-deep/50">
                    <Td>
                      <div className="flex items-center gap-3">
                        <img
                          src={product.imageUrl}
                          alt=""
                          width={96}
                          height={72}
                          loading="lazy"
                          className="h-12 w-16 rounded-surface border border-line bg-paper-deep object-cover"
                        />
                        <div className="min-w-0">
                          <span className="block truncate font-medium text-ink">{product.name}</span>
                          <span className="block truncate text-xs text-muted">{product.slug}</span>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={cx(
                            "inline-flex items-center rounded-pill border px-2 py-0.5 text-[10px] uppercase tracking-[0.1em]",
                            productTypeClass(product),
                          )}
                        >
                          {productTypeLabel(product)}
                        </span>
                        <span className="text-xs text-muted tabular-nums">
                          {pluralise(product.variants.length, "variant")}
                          {product.isBundle ? " · " + pluralise(product.bundleItems.length, "component") : ""}
                        </span>
                      </div>
                    </Td>
                    <Td>{categoriesById.get(product.categoryId)?.name ?? product.categoryName}</Td>
                    <Td align="right">{formatCentavos(product.priceCentavos)}</Td>
                    <Td align="right">
                      <span className="tabular-nums">
                        <span className="inline-flex flex-col items-end gap-1">
                          <span>{product.stock}</span>
                          {product.inStock ? null : (
                            <span className="inline-flex items-center whitespace-nowrap rounded-pill border border-[#d8b6b0] bg-[#f8ecea] px-1 py-0.5 text-[10px] leading-tight text-[#7c3a34]">
                              Out of Stock
                            </span>
                          )}
                        </span>
                      </span>
                    </Td>
                    <Td>
                      <span
                        className={
                          "inline-flex items-center rounded-pill border px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] " +
                          (product.isActive
                            ? "border-[#c9dcc3] bg-[#eef4eb] text-[#3a6335]"
                            : "border-line-strong bg-paper-deep text-muted")
                        }
                      >
                        {product.isActive ? "Visible" : "Hidden"}
                      </span>
                    </Td>
                    <Td align="right">{formatDateTime(product.updatedAt)}</Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => openEdit(product)}
                          className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 hover:text-ink sm:min-h-0"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(product)}
                          className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
                        >
                          {product.isActive ? "Hide" : "Show"}
                        </button>
                        <ConfirmButton
                          armed={pendingDelete === product.id}
                          busy={deletingId === product.id}
                          onArm={() => setPendingDelete(product.id)}
                          onCancel={() => setPendingDelete(null)}
                          onConfirm={() => handleDelete(product)}
                        />
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          </div>

          <ul className="space-y-3 xl:hidden">
            {products.map((product) => (
              <li key={product.id} className="space-y-3 rounded-surface border border-line bg-surface p-4">
                <div className="flex gap-3">
                  <img
                    src={product.imageUrl}
                    alt=""
                    width={96}
                    height={72}
                    loading="lazy"
                    className="h-14 w-20 shrink-0 rounded-surface border border-line bg-paper-deep object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{product.name}</p>
                    <p className="text-xs text-muted">
                      {categoriesById.get(product.categoryId)?.name ?? product.categoryName}
                    </p>
                    <p className="mt-1 text-sm tabular-nums">{formatCentavos(product.priceCentavos)}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={cx(
                          "inline-flex items-center rounded-pill border px-2 py-0.5 text-[10px] uppercase tracking-[0.1em]",
                          productTypeClass(product),
                        )}
                      >
                        {productTypeLabel(product)}
                      </span>
                      <span className="text-muted tabular-nums">
                        {pluralise(product.variants.length, "variant")}
                        {product.isBundle ? " · " + pluralise(product.bundleItems.length, "component") : ""}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted">
                  <span className={product.inStock ? undefined : "text-[#7c3a34]"}>
                    Stock {product.stock}
                    {product.inStock ? null : " · Out of Stock"}
                  </span>
                  <span>{product.isActive ? "Visible" : "Hidden"}</span>
                </div>
                <div className="flex flex-wrap items-center gap-4 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={() => openEdit(product)}
                    className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink underline underline-offset-4 sm:min-h-0"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(product)}
                    className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 sm:min-h-0"
                  >
                    {product.isActive ? "Hide" : "Show"}
                  </button>
                  <ConfirmButton
                    armed={pendingDelete === product.id}
                    busy={deletingId === product.id}
                    onArm={() => setPendingDelete(product.id)}
                    onCancel={() => setPendingDelete(null)}
                    onConfirm={() => handleDelete(product)}
                  />
                </div>
              </li>
            ))}
          </ul>

          <nav
            aria-label="Products pagination"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
          >
            <p className="text-xs text-muted tabular-nums">
              Showing {from}–{to} of {pluralise(total, "product")}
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
