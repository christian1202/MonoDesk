import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { cx, PAGE_CONTAINER } from "./ui";

interface AuthLayoutProps {
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Two-panel account screen: a quiet editorial brand column on the left, the form on the
 * right. Collapses to a single column below the lg breakpoint.
 */
export function AuthLayout({ eyebrow, title, description, children, footer }: AuthLayoutProps) {
  return (
    <div className={cx(PAGE_CONTAINER, "py-12 lg:py-16")}>
      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-[1fr_1.05fr]">
        {/* On a phone this dark column pushed the form below the fold; it is decoration, so it waits for lg.
            The grid stretches both columns and the form card fills its column, so the dark panel and the
            white card always end on the same line. The footer sits under the grid, outside that stretch. */}
        <aside className="order-2 hidden rounded-panel bg-ink p-8 text-paper lg:order-1 lg:flex lg:flex-col lg:p-12">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-paper/60">{eyebrow}</p>
          <h1 className="mt-4 font-display text-[2rem] leading-[1.1] sm:text-4xl">{title}</h1>
          {description ? <p className="mt-4 max-w-sm text-sm leading-relaxed text-paper/70">{description}</p> : null}
          <ul className="mt-10 space-y-4 text-sm leading-relaxed text-paper/75">
            <li className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-pill bg-accent" />
              Keep your delivery details ready at checkout.
            </li>
            <li className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-pill bg-accent" />
              Follow every order from Pending through Completed.
            </li>
            <li className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-pill bg-accent" />
              One password, no marketing email unless you ask.
            </li>
          </ul>
          <p className="mt-auto pt-10 text-xs text-paper/50">
            <Link
              to="/products"
              className="rounded-control underline underline-offset-4 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
            >
              Continue browsing the collection
            </Link>
          </p>
        </aside>

        {/* min-w-0 keeps the dial-code select intrinsic width from widening the grid track past the viewport. */}
        <section className="order-1 w-full max-w-xl min-w-0 justify-self-center lg:order-2 lg:max-w-none">
          <div className="h-full rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
            {children}
          </div>
        </section>
      </div>
      {footer ? <div className="mt-5 text-center text-sm text-muted">{footer}</div> : null}
    </div>
  );
}
