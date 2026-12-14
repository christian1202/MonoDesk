import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { AdminCategory, AdminProduct } from "../../../shared/dto";
import { AdminPageHeader, AdminPageSkeleton, Card, ConfirmButton, LazyListFooter, TableShell, Td, Th } from "../../components/admin";
import { Alert, Button, EmptyState, ErrorNotice, Field, inputClass, textareaClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { formatCentavos, formatDateTime } from "../../lib/format";
import { useLazyList } from "../../lib/use-lazy-list";

interface FormState {
  name: string;
  categoryId: string;
  description: string;
  /** One URL per line; the first line is the cover shown on cards. */
  images: string;
  price: string;
  stock: string;
  isActive: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  categoryId: "",
  description: "",
  images: "",
  price: "",
  stock: "0",
  isActive: true,
};

function splitImageLines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** "1,250.50" → 125050 centavos; null when the string is not a valid peso amount. */
function parsePriceInput(value: string): number | null {
  const cleaned = value.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [pesos = "0", cents = ""] = cleaned.split(".");
  return Number(pesos) * 100 + Number((cents + "00").slice(0, 2));
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[] | null>(null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    const params = new URLSearchParams();
    if (query) {
      params.set("q", query);
    }
    if (status !== "all") {
      params.set("status", status);
    }
    api<{ products: AdminProduct[]; categories: AdminCategory[] }>(
      "/api/admin/products" + (params.toString() ? "?" + params.toString() : ""),
      { signal: controller.signal },
    )
      .then((body) => {
        setProducts(body.products);
        setCategories(body.categories);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason);
        }
      });
    return () => controller.abort();
  }, [query, status, attempt]);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const lazy = useLazyList(products ?? [], 12, [query, status, attempt].join("|"));

  const openCreate = useCallback(() => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, categoryId: categories[0] ? String(categories[0].id) : "" });
    setSaveError(null);
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [categories]);

  const openEdit = useCallback((product: AdminProduct) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      categoryId: String(product.categoryId),
      description: product.description,
      images: product.images.join("\n"),
      price: (product.priceCentavos / 100).toFixed(2),
      stock: String(product.stock),
      isActive: product.isActive,
    });
    setSaveError(null);
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    const priceCentavos = parsePriceInput(form.price);
    const stock = Number.parseInt(form.stock, 10);
    const categoryId = Number.parseInt(form.categoryId, 10);
    const images = splitImageLines(form.images);
    if (images.length === 0) {
      setSaveError(new Error("Add at least one image path, one per line"));
      return;
    }
    if (images.length > 6) {
      setSaveError(new Error("Use at most six images per product"));
      return;
    }
    if (priceCentavos === null || priceCentavos <= 0) {
      setSaveError(new Error("Enter a price greater than zero, for example 1250.00"));
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setSaveError(new Error("Stock must be a whole number, zero or more"));
      return;
    }
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      setSaveError(new Error("Choose a category"));
      return;
    }

    const payload = {
      name: form.name,
      categoryId,
      description: form.description,
      images,
      priceCentavos,
      stock,
      isActive: form.isActive,
    };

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
      setForm(EMPTY_FORM);
      refresh();
    } catch (reason: unknown) {
      setSaveError(reason);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(product: AdminProduct) {
    setNotice(null);
    try {
      await api("/api/admin/products/" + product.id, { method: "PATCH", body: { isActive: !product.isActive } });
      refresh();
    } catch (reason: unknown) {
      setNotice(reason instanceof ApiError ? reason.message : "Could not change visibility.");
    }
  }

  async function handleDelete(product: AdminProduct) {
    setDeletingId(product.id);
    setNotice(null);
    try {
      await api("/api/admin/products/" + product.id, { method: "DELETE" });
      setPendingDelete(null);
      setNotice(product.name + " deleted.");
      refresh();
    } catch (reason: unknown) {
      setPendingDelete(null);
      setNotice(
        reason instanceof ApiError && reason.code === "PRODUCT_REFERENCED"
          ? reason.message
          : reason instanceof ApiError
            ? reason.message
            : "Could not delete this product.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  const formErrors = fieldErrors(saveError);
  const generalSaveError =
    saveError && Object.keys(formErrors).length === 0
      ? saveError instanceof ApiError
        ? saveError.message
        : saveError instanceof Error
          ? saveError.message
          : "Could not save this product."
      : null;

  const categoriesById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Catalogue"
        title="Products"
        description="Editing a product updates the storefront immediately; prices and names already sold stay frozen on the order."
        action={<Button onClick={openCreate}>{formOpen && editingId === null ? "Editing new" : "New product"}</Button>}
      />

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
              <Field label="Name" htmlFor="name" required error={formErrors.name}>
                <input
                  id="name"
                  value={form.name}
                  maxLength={120}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  className={inputClass}
                />
              </Field>
              <Field label="Category" htmlFor="categoryId" required error={formErrors.categoryId}>
                <select
                  id="categoryId"
                  value={form.categoryId}
                  onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))}
                  className={inputClass}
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

            <Field label="Description" htmlFor="description" required error={formErrors.description}>
              <textarea
                id="description"
                value={form.description}
                maxLength={2000}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                className={textareaClass}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Price (PHP)" htmlFor="price" required error={formErrors.priceCentavos} hint="Centavos are handled for you.">
                <input
                  id="price"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))}
                  className={inputClass}
                  placeholder="1250.00"
                />
              </Field>
              <Field label="Stock" htmlFor="stock" required error={formErrors.stock}>
                <input
                  id="stock"
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(event) => setForm((current) => ({ ...current, stock: event.target.value }))}
                  className={inputClass}
                />
              </Field>
              <Field
                label="Images"
                htmlFor="images"
                required
                error={formErrors.images}
                hint="One local /images/ path or https URL per line. The first line is the cover; up to six."
              >
                <textarea
                  id="images"
                  value={form.images}
                  rows={4}
                  onChange={(event) => setForm((current) => ({ ...current, images: event.target.value }))}
                  className={textareaClass}
                  placeholder={"/images/products/example-1.webp\n/images/products/example-2.webp\n/images/products/example-3.webp"}
                />
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))}
                  className="size-4 accent-[#17181a]"
                />
                Visible on the storefront
              </label>
              {splitImageLines(form.images)[0]?.startsWith("/images/") || splitImageLines(form.images)[0]?.startsWith("https://") ? (
                <img
                  src={splitImageLines(form.images)[0]}
                  alt=""
                  width={112}
                  height={84}
                  className="h-16 w-24 rounded-surface border border-line bg-paper-deep object-cover"
                />
              ) : null}
            </div>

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
          placeholder="Search name or slug"
          aria-label="Search products"
          className="h-11 w-full max-w-xs rounded-control border border-line-strong bg-surface px-3 text-base outline-none focus:border-accent sm:h-10 sm:text-sm"
        />
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as "all" | "active" | "inactive")}
          aria-label="Filter by visibility"
          className="h-11 rounded-control border border-line-strong bg-surface px-2 text-base sm:h-10 sm:text-sm"
        >
          <option value="all">All products</option>
          <option value="active">Visible</option>
          <option value="inactive">Hidden</option>
        </select>
        <p className="text-xs text-muted">
          {products === null ? "Loading" : products.length + (products.length === 1 ? " product" : " products")}
        </p>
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
          <div className="hidden md:block">
            <TableShell>
              <thead>
                <tr>
                  <Th>Product</Th>
                  <Th>Category</Th>
                  <Th align="right">Price</Th>
                  <Th align="right">Stock</Th>
                  <Th>Visibility</Th>
                  <Th align="right">Updated</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {lazy.visible.map((product) => (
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
                    <Td>{categoriesById.get(product.categoryId)?.name ?? product.categoryName}</Td>
                    <Td align="right">{formatCentavos(product.priceCentavos)}</Td>
                    <Td align="right">
                      <span className={product.stock === 0 ? "text-[#7c3a34]" : undefined}>{product.stock}</span>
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

          <ul className="space-y-3 md:hidden">
            {lazy.visible.map((product) => (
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
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Stock {product.stock}</span>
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
