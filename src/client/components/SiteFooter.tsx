import { Link } from "react-router-dom";
import { Eyebrow } from "./ui";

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

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-paper-deep">
      <div className="mx-auto grid grid-cols-1 max-w-[1200px] gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <p className="font-display text-2xl">
            MonoDesk<span className="text-accent">.</span>
          </p>
          <p className="max-w-xs text-sm leading-relaxed text-muted">
            Desk objects for people who think on paper. Designed in Manila, made in small batches from aluminium,
            walnut and brass.
          </p>
          <p className="max-w-xs text-xs leading-relaxed text-muted">
            We ship worldwide from our Makati warehouse: 2–5 days across the Philippines, 5–10 days internationally.
          </p>
          <address className="space-y-1 text-sm not-italic leading-relaxed text-muted">
            <p>Unit 4B, Warehouse 8</p>
            <p>1188 Chino Roces Avenue</p>
            <p>Makati City, Metro Manila 1231</p>
            <p>
              <a href="mailto:hello@monodesk.ph" className="underline underline-offset-4 hover:text-ink">
                hello@monodesk.ph
              </a>
              <span className="mx-2 text-line-strong">/</span>
              +63 2 8555 0143
            </p>
          </address>
        </div>

        <div className="space-y-3">
          <Eyebrow>Shop</Eyebrow>
          <ul className="space-y-2 text-sm text-muted">
            <li>
              <Link to="/products" className="hover:text-ink">
                All products
              </Link>
            </li>
            <li>
              <Link to="/products?category=desk-accessories" className="hover:text-ink">
                Desk accessories
              </Link>
            </li>
            <li>
              <Link to="/products?category=writing-tools" className="hover:text-ink">
                Writing tools
              </Link>
            </li>
            <li>
              <Link to="/products?category=paper-goods" className="hover:text-ink">
                Paper goods
              </Link>
            </li>
            <li>
              <Link to="/products?category=lighting" className="hover:text-ink">
                Lighting
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <Eyebrow>Support</Eyebrow>
          <ul className="space-y-2 text-sm text-muted">
            {SUPPORT_LINKS.map((link) => (
              <li key={link.label}>
                <Link to={link.to} className="hover:text-ink">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <Eyebrow>Studio</Eyebrow>
          <ul className="space-y-2 text-sm text-muted">
            {STUDIO_LINKS.map((link) => (
              <li key={link.label}>
                <Link to={link.to} className="hover:text-ink">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link to="/account" className="hover:text-ink">
                Your account
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© 2026 MonoDesk Studio. A fictional store built for a Cloudflare Workers assessment.</p>
          <ul className="flex items-center gap-5">
            <li>
              <a href="https://www.instagram.com/" target="_blank" rel="noreferrer noopener" className="hover:text-ink" aria-label="MonoDesk on Instagram">
                Instagram
              </a>
            </li>
            <li>
              <a href="https://www.facebook.com/" target="_blank" rel="noreferrer noopener" className="hover:text-ink" aria-label="MonoDesk on Facebook">
                Facebook
              </a>
            </li>
            <li>
              <a href="https://www.pinterest.com/" target="_blank" rel="noreferrer noopener" className="hover:text-ink" aria-label="MonoDesk on Pinterest">
                Pinterest
              </a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
