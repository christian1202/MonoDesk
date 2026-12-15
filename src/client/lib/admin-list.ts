import { useEffect, useRef } from "react";

export const ADMIN_LIST_PAGE_SIZE = 12;
export const ADMIN_SEARCH_DEBOUNCE_MS = 300;

export interface AdminListFilters {
  q?: string;
  status?: string;
  categoryId?: string;
  lowStock?: boolean;
}

export type AdminListFilterKey = keyof AdminListFilters;
export const ADMIN_LIST_FILTER_ORDER: readonly AdminListFilterKey[] = ["q", "status", "categoryId", "lowStock"];

export function adminListFilterParams(
  filters: AdminListFilters,
  order: readonly AdminListFilterKey[] = ADMIN_LIST_FILTER_ORDER,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of order) {
    if (key === "q" && filters.q) {
      params.set("q", filters.q);
    } else if (key === "status" && filters.status && filters.status !== "all") {
      params.set("status", filters.status);
    } else if (key === "categoryId" && filters.categoryId) {
      params.set("categoryId", filters.categoryId);
    } else if (key === "lowStock" && filters.lowStock) {
      params.set("lowStock", "1");
    }
  }
  return params;
}

export function adminListFetchUrl(
  basePath: string,
  filters: AdminListFilters,
  page: number,
  order: readonly AdminListFilterKey[] = ADMIN_LIST_FILTER_ORDER,
  pageSize = ADMIN_LIST_PAGE_SIZE,
): string {
  const params = adminListFilterParams(filters, order);
  params.set("page", String(page));
  params.set("pageSize", String(pageSize));
  return basePath + "?" + params.toString();
}

export function adminListExportUrl(
  basePath: string,
  filters: AdminListFilters,
  order: readonly AdminListFilterKey[] = ADMIN_LIST_FILTER_ORDER,
): string {
  const query = adminListFilterParams(filters, order).toString();
  return basePath + (query ? "?" + query : "");
}

export function adminListRange(
  total: number,
  page: number,
  pageSize = ADMIN_LIST_PAGE_SIZE,
): { from: number; to: number } {
  return {
    from: total === 0 ? 0 : (page - 1) * pageSize + 1,
    to: Math.min(total, page * pageSize),
  };
}

export function goToAdminListPage(
  next: number,
  page: number,
  totalPages: number,
  setPage: (page: number) => void,
): void {
  if (next === page || next < 1 || next > totalPages) {
    return;
  }
  setPage(next);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function useDebouncedAdminSearch(search: string, query: string, onApply: (next: string) => void): void {
  const onApplyRef = useRef(onApply);
  onApplyRef.current = onApply;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim();
      if (next !== query) {
        onApplyRef.current(next);
      }
    }, ADMIN_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [search, query]);
}
