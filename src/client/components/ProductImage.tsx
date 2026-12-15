import type { ImgHTMLAttributes } from "react";

/**
 * Responsive product image wrapper.
 *
 * Every local photograph at `/images/products/<name>.webp` has generated
 * `<name>-480.webp` (480w) and `<name>-800.webp` (800w) siblings alongside the
 * 1200w original, so those paths get a full `srcSet`. Anything else - external
 * URLs, other paths, already-suffixed variants, WebP paths outside the product
 * folder, or URLs with a query/hash - falls back to a plain `src` with no
 * invented files. Layout classes are left to the caller via normal img props.
 */

const LOCAL_PRODUCT_IMAGE = /^\/images\/products\/([A-Za-z0-9][A-Za-z0-9._-]*)\.webp$/;
const GENERATED_VARIANT_SUFFIX = /-(?:480|800)$/;

/**
 * Default `sizes` for the product-card grid: 2 columns on phones, 3 from md,
 * 4 from lg, and the 3-column products grid at xl.
 */
export const DEFAULT_PRODUCT_IMAGE_SIZES =
  "(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw";

/** Build the 480w/800w/1200w srcSet for generated local product artwork, or undefined. */
export function buildProductImageSrcSet(src: string): string | undefined {
  const match = LOCAL_PRODUCT_IMAGE.exec(src);
  if (!match) {
    return undefined;
  }
  const stem = match[1];
  if (!stem || GENERATED_VARIANT_SUFFIX.test(stem)) {
    return undefined;
  }
  return `/images/products/${stem}-480.webp 480w, /images/products/${stem}-800.webp 800w, ${src} 1200w`;
}

export type ProductImageProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  "src" | "srcSet" | "alt" | "width" | "height" | "sizes" | "loading" | "decoding" | "fetchPriority"
> & {
  /** Image URL; local `/images/products/*.webp` paths get a responsive srcSet. */
  src: string;
  alt: string;
  /** Responsive sizes hint; only applied when a srcSet is generated. */
  sizes?: string;
  /** Shorthand for `loading="eager"`; an explicit `loading` prop takes precedence. */
  eager?: boolean;
  loading?: "eager" | "lazy";
  fetchPriority?: "high" | "low" | "auto";
  width?: number;
  height?: number;
  decoding?: "async" | "sync" | "auto";
};

export function ProductImage({
  src,
  alt,
  sizes = DEFAULT_PRODUCT_IMAGE_SIZES,
  eager = false,
  loading,
  fetchPriority,
  width = 1200,
  height = 900,
  decoding = "async",
  ...rest
}: ProductImageProps) {
  const srcSet = buildProductImageSrcSet(src);
  const resolvedLoading = loading ?? (eager ? "eager" : "lazy");
  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      width={width}
      height={height}
      loading={resolvedLoading}
      decoding={decoding}
      fetchPriority={fetchPriority}
    />
  );
}
