import { Link } from "react-router-dom";
import type { StoreProduct } from "../../shared/dto";
import { formatCentavos } from "../lib/format";
import { StarRating } from "./StarRating";
import { Button } from "./ui";

interface ProductCardProps {
  product: StoreProduct;
  onAdd: (product: StoreProduct) => void;
  eager?: boolean;
}

export function ProductCard({ product, onAdd, eager = false }: ProductCardProps) {
  const lowStock = product.inStock && product.stock <= 5;

  return (
    <article className="group flex flex-col">
      <Link
        to={"/products/" + product.slug}
        className="block overflow-hidden rounded-surface border border-line bg-paper-deep"
        tabIndex={-1}
        aria-hidden="true"
      >
        <img
          src={product.imageUrl}
          alt=""
          width={1200}
          height={900}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </Link>

      <div className="flex flex-1 flex-col gap-1 pt-3">
        <p className="text-[10px] uppercase tracking-[0.18em] text-muted">{product.categoryName}</p>
        <h3 className="font-display text-lg leading-snug">
          <Link to={"/products/" + product.slug} className="hover:text-accent">
            {product.name}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm leading-relaxed text-muted">{product.description}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
          {product.reviewCount > 0 ? (
            <StarRating value={product.ratingAverage} count={product.reviewCount} />
          ) : (
            <span>No reviews yet</span>
          )}
          {product.soldCount > 0 ? <span>· {product.soldCount} sold</span> : null}
        </div>

        <div className="mt-2 flex items-end justify-between gap-3 border-t border-line pt-3">
          <div>
            <p className="text-sm font-medium tabular-nums">{formatCentavos(product.priceCentavos)}</p>
            <p className="text-[11px] text-muted">
              {product.inStock ? (lowStock ? "Only " + product.stock + " left" : "In stock") : "Out of stock"}
            </p>
          </div>
          <Button size="sm" variant="secondary" disabled={!product.inStock} onClick={() => onAdd(product)}>
            Add
          </Button>
        </div>
      </div>
    </article>
  );
}
