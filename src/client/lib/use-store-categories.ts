import { useCallback, useEffect, useState } from "react";
import type { StoreCategory } from "../../shared/dto";
import { api, readStoreCache } from "./api";

const CATEGORIES_PATH = "/api/store/categories";

interface CategoriesResponse {
  categories: StoreCategory[];
}

function readCachedCategories(): StoreCategory[] | undefined {
  return readStoreCache<CategoriesResponse>(CATEGORIES_PATH)?.categories;
}

export interface UseStoreCategoriesResult {
  categories: StoreCategory[];
  loading: boolean;
  error: unknown;
  retry: () => void;
}

/**
 * Storefront category shelves shared by the header and the products filter.
 * Reads the paint cache first, then revalidates through the API cache.
 */
export function useStoreCategories(): UseStoreCategoriesResult {
  const [categories, setCategories] = useState<StoreCategory[]>(() => readCachedCategories() ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api<CategoriesResponse>(CATEGORIES_PATH, { signal: controller.signal })
      .then((body) => {
        if (controller.signal.aborted) return;
        setCategories(body.categories);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        // Callers have always treated a failed load as an empty shelf list, not stale data.
        setCategories([]);
        setError(reason);
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  return { categories, loading, error, retry };
}
