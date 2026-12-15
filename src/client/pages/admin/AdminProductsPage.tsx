import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import type { AdminCategory, AdminProduct } from "../../../shared/dto";
import { LOW_STOCK_THRESHOLD } from "../../../shared/order-rules";
import { AdminPageHeader, AdminPageSkeleton, Card, ConfirmButton, TableShell, Td, Th } from "../../components/admin";
import { Alert, Button, EmptyState, ErrorNotice, Field, cx, inputClass, selectClass, textareaClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { formatCentavos, formatDateTime, pluralise } from "../../lib/format";

const PAGE_SIZE = 12;
const MAX_VARIANTS = 20;
const MAX_BUNDLE_ITEMS = 20;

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

interface VariantFormState {
  key: string;
  id?: number;
  name: string;
  finish: string;
  color: string;
  material: string;
  sku: string;
  price: string;
  stock: string;
  isActive: boolean;
  imageUrl: string | null;
}

interface BundleItemFormState {
  productId: number;
  quantity: string;
}

interface FormState {
  name: string;
  categoryId: string;
  description: string;
  /** One URL per line; the first line is the cover shown on cards. */
  images: string;
  price: string;
  stock: string;
  isActive: boolean;
  isBundle: boolean;
  variants: VariantFormState[];
  bundleItems: BundleItemFormState[];
}

interface VariantPayload {
  id?: number;
  name: string;
  finish: string | null;
  color: string | null;
  material: string | null;
  sku: string | null;
  priceCentavos: number;
  stock: number;
  imageUrl: string | null;
  isActive: boolean;
}

interface BundleItemPayload {
  productId: number;
  quantity: number;
}

interface ProductPayload {
  name: string;
  categoryId: number;
  description: string;
  images: string[];
  priceCentavos: number;
  stock: number;
  isActive: boolean;
  isBundle: boolean;
  variants: VariantPayload[];
  bundleItems: BundleItemPayload[];
}

let variantKeySeed = 0;

function newVariantKey(): string {
  variantKeySeed += 1;
  return "variant-row-" + variantKeySeed;
}

function emptyForm(categoryId = ""): FormState {
  return {
    name: "",
    categoryId,
    description: "",
    images: "",
    price: "",
    stock: "0",
    isActive: true,
    isBundle: false,
    variants: [],
    bundleItems: [],
  };
}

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

function parseStockInput(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 1_000_000 ? parsed : null;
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
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [categoryId, setCategoryId] = useState("");
  const [lowStock, setLowStock] = useState(() => {
    const value = searchParams.get("lowStock");
    return value === "1" || value === "true";
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm());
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim();
      if (next !== query) {
        setQuery(next);
        setPage(1);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, query]);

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
    if (categoryId) {
      params.set("categoryId", categoryId);
    }
    if (lowStock) {
      params.set("lowStock", "1");
    }
    params.set("page", String(page));
    params.set("pageSize", String(PAGE_SIZE));
    api<AdminProductsResponse>("/api/admin/products?" + params.toString(), {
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
  }, [query, status, categoryId, lowStock, page, attempt]);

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
    setForm(emptyForm(categories[0] ? String(categories[0].id) : ""));
    setClientErrors({});
    setSaveError(null);
    setBundlePickerValue("");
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
      isBundle: product.isBundle,
      variants: product.variants.map((variant) => ({
        key: newVariantKey(),
        id: variant.id,
        name: variant.name,
        finish: variant.finish ?? "",
        color: variant.color ?? "",
        material: variant.material ?? "",
        sku: variant.sku ?? "",
        price: (variant.priceCentavos / 100).toFixed(2),
        stock: String(variant.stock),
        isActive: variant.isActive,
        imageUrl: variant.imageUrl ?? null,
      })),
      bundleItems: product.bundleItems.map((item) => ({
        productId: item.productId,
        quantity: String(item.quantity),
      })),
    });
    setClientErrors({});
    setSaveError(null);
    setBundlePickerValue("");
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  function updateForm(updater: (current: FormState) => FormState) {
    setForm(updater);
    setClientErrors({});
    setSaveError(null);
  }

  function setIsBundle(checked: boolean) {
    updateForm((current) => ({ ...current, isBundle: checked }));
    setBundlePickerValue("");
  }

  function addVariant() {
    updateForm((current) => {
      if (current.variants.length >= MAX_VARIANTS) {
        return current;
      }
      const price = parsePriceInput(current.price) !== null ? current.price : "";
      return {
        ...current,
        variants: [
          ...current.variants,
          {
            key: newVariantKey(),
            name: "",
            finish: "",
            color: "",
            material: "",
            sku: "",
            price,
            stock: "0",
            isActive: true,
            imageUrl: null,
          },
        ],
      };
    });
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
    updateForm((current) => {
      if (
        current.bundleItems.length >= MAX_BUNDLE_ITEMS ||
        current.bundleItems.some((item) => item.productId === productId)
      ) {
        return current;
      }
      return {
        ...current,
        bundleItems: [...current.bundleItems, { productId, quantity: "1" }],
      };
    });
    setBundlePickerValue("");
  }

  function updateBundleQuantity(index: number, quantity: string) {
    updateForm((current) => ({
      ...current,
      bundleItems: current.bundleItems.map((item, itemIndex) =>
        itemIndex === index ? { ...item, quantity } : item,
      ),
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
    if (next === page || next < 1 || next > totalPages) {
      return;
    }
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setClientErrors({});

    const name = form.name.trim();
    const description = form.description.trim();
    const images = splitImageLines(form.images);
    const priceCentavos = parsePriceInput(form.price);
    const parsedCategoryId = Number.parseInt(form.categoryId, 10);
    const errors: Record<string, string> = {};

    if (!name) {
      errors.name = "Product name is required";
    } else if (name.length > 120) {
      errors.name = "Must be 120 characters or fewer";
    }
    if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
      errors.categoryId = "Choose a category";
    }
    if (!description) {
      errors.description = "Description is required";
    } else if (description.length > 2000) {
      errors.description = "Must be 2000 characters or fewer";
    }
    if (images.length === 0) {
      errors.images = "Add at least one image path, one per line";
    } else if (images.length > 6) {
      errors.images = "Use at most six images per product";
    }
    if (priceCentavos === null || priceCentavos <= 0) {
      errors.priceCentavos = "Enter a price greater than zero, for example 1250.00";
    } else if (priceCentavos > 100_000_000) {
      errors.priceCentavos = "Price is too large";
    }

    const variantsPayload: VariantPayload[] = [];
    if (form.isBundle) {
      if (form.bundleItems.length === 0) {
        errors.bundleItems = "Add at least one component to the bundle.";
      } else if (form.bundleItems.length > MAX_BUNDLE_ITEMS) {
        errors.bundleItems = "Use at most " + MAX_BUNDLE_ITEMS + " components per bundle.";
      }
      const seenComponents = new Set<number>();
      form.bundleItems.forEach((item, index) => {
        if (!Number.isInteger(item.productId) || item.productId <= 0) {
          errors["bundleItems." + index + ".productId"] = "Choose a component product";
        }
        if (seenComponents.has(item.productId)) {
          errors.bundleItems = "Each component may appear only once.";
        }
        seenComponents.add(item.productId);
        const quantity = Number.parseInt(item.quantity.trim(), 10);
        if (
          !/^\d+$/.test(item.quantity.trim()) ||
          !Number.isInteger(quantity) ||
          quantity < 1 ||
          quantity > 99
        ) {
          errors["bundleItems." + index + ".quantity"] = "Quantity must be a whole number from 1 to 99";
        }
      });
    } else {
      if (form.variants.length > MAX_VARIANTS) {
        errors.variants = "Use at most " + MAX_VARIANTS + " variants per product.";
      }
      const variantNames = new Set<string>();
      form.variants.forEach((variant, index) => {
        const variantName = variant.name.trim();
        if (!variantName) {
          errors["variants." + index + ".name"] = "Variant name is required";
        } else if (variantName.length > 80) {
          errors["variants." + index + ".name"] = "Must be 80 characters or fewer";
        } else {
          const key = variantName.toLowerCase();
          if (variantNames.has(key)) {
            errors["variants." + index + ".name"] = "Variant names must be unique.";
          } else {
            variantNames.add(key);
          }
        }
        const variantPrice = parsePriceInput(variant.price);
        if (variantPrice === null || variantPrice <= 0) {
          errors["variants." + index + ".priceCentavos"] = "Enter a price greater than zero";
        } else if (variantPrice > 100_000_000) {
          errors["variants." + index + ".priceCentavos"] = "Price is too large";
        }
        const variantStock = parseStockInput(variant.stock);
        if (variantStock === null) {
          errors["variants." + index + ".stock"] = "Stock must be a whole number, zero or more";
        }
        if (variant.finish.trim().length > 60) {
          errors["variants." + index + ".finish"] = "Must be 60 characters or fewer";
        }
        if (variant.color.trim().length > 60) {
          errors["variants." + index + ".color"] = "Must be 60 characters or fewer";
        }
        if (variant.material.trim().length > 60) {
          errors["variants." + index + ".material"] = "Must be 60 characters or fewer";
        }
        if (variant.sku.trim().length > 80) {
          errors["variants." + index + ".sku"] = "Must be 80 characters or fewer";
        }
        variantsPayload.push({
          ...(variant.id !== undefined ? { id: variant.id } : {}),
          name: variantName,
          finish: variant.finish.trim() || null,
          color: variant.color.trim() || null,
          material: variant.material.trim() || null,
          sku: variant.sku.trim() || null,
          priceCentavos: variantPrice ?? 0,
          stock: variantStock ?? 0,
          imageUrl: variant.imageUrl,
          isActive: variant.isActive,
        });
      });
      if (form.variants.length === 0 && parseStockInput(form.stock) === null) {
        errors.stock = "Stock must be a whole number, zero or more";
      }
    }

    if (Object.keys(errors).length > 0) {
      setClientErrors(errors);
      return;
    }

    const bundleItemsPayload: BundleItemPayload[] = form.isBundle
      ? form.bundleItems.map((item) => ({
          productId: item.productId,
          quantity: Number.parseInt(item.quantity.trim(), 10),
        }))
      : [];
    const priceValue = priceCentavos ?? 0;
    const stock = form.isBundle
      ? 0
      : variantsPayload.length > 0
        ? variantsPayload.reduce((sum, variant) => sum + (variant.isActive ? variant.stock : 0), 0)
        : parseStockInput(form.stock) ?? 0;
    const payload: ProductPayload = {
      name,
      categoryId: Number.isInteger(parsedCategoryId) && parsedCategoryId > 0 ? parsedCategoryId : 0,
      description,
      images,
      priceCentavos: priceValue,
      stock,
      isActive: form.isActive,
      isBundle: form.isBundle,
      variants: form.isBundle ? [] : variantsPayload,
      bundleItems: bundleItemsPayload,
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
      setForm(emptyForm());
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

  const derivedStock = form.isBundle
    ? 0
    : form.variants.length > 0
      ? form.variants.reduce((sum, variant) => {
          const parsed = parseStockInput(variant.stock);
          return sum + (variant.isActive && parsed !== null ? parsed : 0);
        }, 0)
      : null;
  const stockDisplay = derivedStock !== null ? String(derivedStock) : form.stock;

  const exportParams = new URLSearchParams();
  if (query) {
    exportParams.set("q", query);
  }
  if (status !== "all") {
    exportParams.set("status", status);
  }
  if (categoryId) {
    exportParams.set("categoryId", categoryId);
  }
  if (lowStock) {
    exportParams.set("lowStock", "1");
  }
  const exportHref = "/api/admin/products/export" + (exportParams.toString() ? "?" + exportParams.toString() : "");
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);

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
                  maxLength={120}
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
                maxLength={2000}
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
                hint="One local /images/ path or https URL per line. The first line is the cover; up to six."
              >
                <textarea
                  id="images"
                  value={form.images}
                  rows={4}
                  onChange={(event) => updateForm((current) => ({ ...current, images: event.target.value }))}
                  className={textareaClass}
                  placeholder={"/images/products/example-1.webp\n/images/products/example-2.webp\n/images/products/example-3.webp"}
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
                  onChange={(event) =>
                    updateForm((current) => ({ ...current, isActive: event.target.checked }))
                  }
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
            {errors.isBundle ? (
              <p className="text-xs text-[#7c3a34]" role="alert">
                {errors.isBundle}
              </p>
            ) : null}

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
                      <label
                        htmlFor="bundle-component"
                        className="mb-1.5 block text-[13px] font-medium text-ink-soft"
                      >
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
                      disabled={!bundlePickerValue || form.bundleItems.length >= MAX_BUNDLE_ITEMS}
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
                              max={99}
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
                      Optional. Leave empty for a single-SKU product. Product stock is the sum of active variant
                      stock.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={addVariant}
                    disabled={form.variants.length >= MAX_VARIANTS}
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
                      <li
                        key={variant.key}
                        className="space-y-3 rounded-surface border border-line bg-paper/40 p-4"
                      >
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
                              maxLength={80}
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
                              maxLength={60}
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
                              maxLength={60}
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
                              maxLength={60}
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
                              maxLength={80}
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
          placeholder="Search name or slug"
          aria-label="Search products"
          className="h-11 w-full max-w-xs rounded-control border border-line-strong bg-surface px-3 text-base outline-none focus:border-accent sm:h-10 sm:text-sm"
        />
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as "all" | "active" | "inactive");
            setPage(1);
          }}
          aria-label="Filter by visibility"
          className="h-11 rounded-control border border-line-strong bg-surface px-2 text-base sm:h-10 sm:text-sm"
        >
          <option value="all">All products</option>
          <option value="active">Visible</option>
          <option value="inactive">Hidden</option>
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
                          {product.isBundle
                            ? " · " + pluralise(product.bundleItems.length, "component")
                            : ""}
                        </span>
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
