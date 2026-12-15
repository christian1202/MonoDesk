import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AdminCategory } from "../../../shared/dto";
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
import { Alert, Button, EmptyState, ErrorNotice } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { formatDate } from "../../lib/format";
import { useLazyList } from "../../lib/use-lazy-list";

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<AdminCategory[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"info" | "error">("info");
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  const lazy = useLazyList(categories ?? [], 12, String(attempt));

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api<{ categories: AdminCategory[] }>("/api/admin/categories", { signal: controller.signal })
      .then((body) => setCategories(body.categories))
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

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating || !newName.trim()) {
      return;
    }
    setCreating(true);
    try {
      await api("/api/admin/categories", { method: "POST", body: { name: newName.trim() } });
      setNewName("");
      report("Category created.");
      refresh();
    } catch (reason: unknown) {
      report(reason instanceof ApiError ? reason.message : "Could not create this category.", "error");
    } finally {
      setCreating(false);
    }
  }

  async function handleRename(category: AdminCategory) {
    const name = editName.trim();
    if (!name || savingEdit) {
      return;
    }
    setSavingEdit(true);
    try {
      await api("/api/admin/categories/" + category.id, { method: "PATCH", body: { name } });
      setEditingId(null);
      report("Category renamed.");
      refresh();
    } catch (reason: unknown) {
      report(reason instanceof ApiError ? reason.message : "Could not rename this category.", "error");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(category: AdminCategory) {
    setDeletingId(category.id);
    try {
      await api("/api/admin/categories/" + category.id, { method: "DELETE" });
      setPendingDelete(null);
      report("Category deleted.");
      refresh();
    } catch (reason: unknown) {
      setPendingDelete(null);
      report(
        reason instanceof ApiError && reason.code === "CATEGORY_IN_USE"
          ? reason.message
          : reason instanceof ApiError
            ? reason.message
            : "Could not delete this category.",
        "error",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        eyebrow="Catalogue"
        title="Categories"
        description="Shelves on the storefront. A category with products assigned cannot be deleted; move its products first."
      />

      {notice ? (
        <Alert tone={noticeTone}>
          <div className="flex items-start justify-between gap-4">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs uppercase tracking-[0.12em] underline underline-offset-4"
            >
              Dismiss
            </button>
          </div>
        </Alert>
      ) : null}

      <Card className="max-w-xl">
        <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
          <label htmlFor="new-category" className="w-full space-y-1.5">
            <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">New category</span>
            <input
              id="new-category"
              value={newName}
              maxLength={60}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="e.g. Archive and storage"
              className="h-11 w-full rounded-control border border-line-strong bg-surface px-3 text-base outline-none focus:border-accent sm:h-10 sm:text-sm"
            />
          </label>
          <Button type="submit" loading={creating} disabled={!newName.trim()}>
            Add category
          </Button>
        </form>
      </Card>

      {error ? (
        <ErrorNotice error={error} onRetry={refresh} />
      ) : categories === null ? (
        <AdminPageSkeleton label="Loading categories" />
      ) : categories.length === 0 ? (
        <EmptyState title="No categories yet" description="Create the first shelf above." />
      ) : (
        <>
          <div className="hidden xl:block">
            <TableShell>
              <thead>
                <tr>
                  <Th>Category</Th>
                  <Th>Slug</Th>
                  <Th align="right">Products</Th>
                  <Th align="right">Created</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {lazy.visible.map((category) => (
                  <tr key={category.id} className="transition-colors hover:bg-paper-deep/50">
                    <Td>
                      {editingId === category.id ? (
                        <input
                          value={editName}
                          maxLength={60}
                          autoFocus
                          onChange={(event) => setEditName(event.target.value)}
                          className="h-11 w-56 rounded-control border border-line-strong bg-surface px-2 text-base outline-none focus:border-accent sm:h-9 sm:text-sm"
                          aria-label={"Rename " + category.name}
                        />
                      ) : (
                        <span className="font-medium text-ink">{category.name}</span>
                      )}
                    </Td>
                    <Td>
                      <code className="text-xs text-muted">{category.slug}</code>
                    </Td>
                    <Td align="right">{category.productCount}</Td>
                    <Td align="right">{formatDate(category.createdAt)}</Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-3">
                        {editingId === category.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleRename(category)}
                              disabled={savingEdit}
                              className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink underline underline-offset-4 disabled:opacity-50 sm:min-h-0"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 sm:min-h-0"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(category.id);
                              setEditName(category.name);
                            }}
                            className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink-soft underline underline-offset-4 hover:text-ink sm:min-h-0"
                          >
                            Rename
                          </button>
                        )}
                        <ConfirmButton
                          armed={pendingDelete === category.id}
                          busy={deletingId === category.id}
                          onArm={() => setPendingDelete(category.id)}
                          onCancel={() => setPendingDelete(null)}
                          onConfirm={() => handleDelete(category)}
                        />
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableShell>
          </div>

          <ul className="space-y-3 xl:hidden">
            {lazy.visible.map((category) => (
              <li key={category.id} className="space-y-3 rounded-surface border border-line bg-surface p-4">
                {editingId === category.id ? (
                  <input
                    value={editName}
                    maxLength={60}
                    onChange={(event) => setEditName(event.target.value)}
                    className="h-11 w-full rounded-control border border-line-strong bg-surface px-2 text-base outline-none focus:border-accent sm:h-9 sm:text-sm"
                    aria-label={"Rename " + category.name}
                  />
                ) : (
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{category.name}</p>
                    <span className="text-xs text-muted tabular-nums">{category.productCount} products</span>
                  </div>
                )}
                <p className="text-xs text-muted">
                  {category.slug} · added {formatDate(category.createdAt)}
                </p>
                <div className="flex flex-wrap items-center gap-4 border-t border-line pt-3">
                  {editingId === category.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleRename(category)}
                        disabled={savingEdit}
                        className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink underline underline-offset-4 disabled:opacity-50 sm:min-h-0"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-muted underline underline-offset-4 sm:min-h-0"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(category.id);
                        setEditName(category.name);
                      }}
                      className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.14em] text-ink underline underline-offset-4 sm:min-h-0"
                    >
                      Rename
                    </button>
                  )}
                  <ConfirmButton
                    armed={pendingDelete === category.id}
                    busy={deletingId === category.id}
                    onArm={() => setPendingDelete(category.id)}
                    onCancel={() => setPendingDelete(null)}
                    onConfirm={() => handleDelete(category)}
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
