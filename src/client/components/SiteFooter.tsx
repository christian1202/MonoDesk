import { Link } from "react-router-dom";
import { cx, Eyebrow, linkClass, PAGE_CONTAINER } from "./ui";

const SUPPORT_LINKS = [
  { label: "Shipping and returns", to: "/support/shipping-returns" },
  { label: "Product care", to: "/support/product-care" },
  { label: "Contact us", to: "/support/contact" },
  { label: "Track an order", to: "/track-order" },
  { label: "Terms & Conditions", to: "/terms" },
];

const STUDIO_LINKS = [
  { label: "Our studio", to: "/studio/our-studio" },
  { label: "Materials", to: "/studio/materials" },
  { label: "Sustainability", to: "/studio/sustainability" },
  { label: "Careers", to: "/studio/careers" },
];

const FOOTER_LINK =
  "inline-flex min-h-11 items-center rounded-control transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 lg:min-h-0 lg:py-1.5";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-paper-deep">
      <div
        className={cx(
          PAGE_CONTAINER,
          "grid grid-cols-2 gap-x-6 gap-y-10 py-12 sm:grid-cols-3 sm:py-14 lg:grid-cols-[1.4fr_1fr_1fr_1fr]",
        )}
      >
        <div className="col-span-2 space-y-4 sm:col-span-3 lg:col-span-1">
          <p className="font-display text-2xl">
            MonoDesk<span className="text-accent">.</span>
          </p>
          <p className="max-w-xs text-sm leading-relaxed text-muted">
            Desk objects for people who think on paper. Designed in Manila, made in small batches from aluminium, walnut
            and brass.
          </p>
          <p className="max-w-xs text-xs leading-relaxed text-muted">
            We ship worldwide from our Makati warehouse: 2–5 days across the Philippines, 5–10 days internationally.
          </p>
          <address className="space-y-1 text-sm not-italic leading-relaxed text-muted">
            <p>Unit 4B, Warehouse 8</p>
            <p>1188 Chino Roces Avenue</p>
            <p>Makati City, Metro Manila 1231</p>
            <p>
              <a href="mailto:hello@monodesk.ph" className={linkClass}>
                hello@monodesk.ph
              </a>
              <span className="mx-2 text-line-strong">/</span>
              +63 2 8555 0143
            </p>
          </address>
        </div>

        <div className="space-y-3">
          <Eyebrow>Shop</Eyebrow>
          <ul className="space-y-0 text-sm text-muted">
            <li>
              <Link to="/products" className={FOOTER_LINK}>
                All products
              </Link>
            </li>
            <li>
              <Link to="/products?category=desk-accessories" className={FOOTER_LINK}>
                Desk accessories
              </Link>
            </li>
            <li>
              <Link to="/products?category=writing-tools" className={FOOTER_LINK}>
                Writing tools
              </Link>
            </li>
            <li>
              <Link to="/products?category=paper-goods" className={FOOTER_LINK}>
                Paper goods
              </Link>
            </li>
            <li>
              <Link to="/products?category=lighting" className={FOOTER_LINK}>
                Lighting
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <Eyebrow>Support</Eyebrow>
          <ul className="space-y-0 text-sm text-muted">
            {SUPPORT_LINKS.map((link) => (
              <li key={link.label}>
                <Link to={link.to} className={FOOTER_LINK}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <Eyebrow>Studio</Eyebrow>
          <ul className="space-y-0 text-sm text-muted">
            {STUDIO_LINKS.map((link) => (
              <li key={link.label}>
                <Link to={link.to} className={FOOTER_LINK}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/account" className={FOOTER_LINK}>
                Your account
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div
          className={cx(
            PAGE_CONTAINER,
            "flex flex-col gap-2 py-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-5",
          )}
        >
          <p className="leading-relaxed">
            © 2026 MonoDesk Studio. A fictional store built for a Cloudflare Workers assessment.
          </p>
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-0">
            <li>
              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noreferrer noopener"
                className={FOOTER_LINK}
                aria-label="MonoDesk on Instagram"
              >
                Instagram
              </a>
            </li>
            <li>
              <a
                href="https://www.facebook.com/"
                target="_blank"
                rel="noreferrer noopener"
                className={FOOTER_LINK}
                aria-label="MonoDesk on Facebook"
              >
                Facebook
              </a>
            </li>
            <li>
              <a
                href="https://www.pinterest.com/"
                target="_blank"
                rel="noreferrer noopener"
                className={FOOTER_LINK}
                aria-label="MonoDesk on Pinterest"
              >
                Pinterest
              </a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
