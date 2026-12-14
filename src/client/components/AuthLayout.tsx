import type { ReactNode } from "react";
import { Link } from "react-router-dom";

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
    <div className="mx-auto grid grid-cols-1 max-w-[1200px] gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_1.05fr] md:items-start lg:items-center lg:py-20">
      {/* On a phone this dark column pushed the form below the fold; it is decoration, so it waits for lg. */}
      <aside className="order-2 hidden rounded-panel bg-ink p-8 text-paper lg:order-1 lg:block lg:p-12">
        <p className="text-[11px] uppercase tracking-[0.22em] text-paper/60">{eyebrow}</p>
        <h1 className="mt-4 font-display text-[2rem] leading-[1.1] sm:text-4xl">{title}</h1>
        {description ? <p className="mt-4 max-w-sm text-sm leading-relaxed text-paper/70">{description}</p> : null}
        <ul className="mt-10 space-y-4 text-sm text-paper/75">
          <li className="flex gap-3">
            <span className="mt-1 size-1.5 shrink-0 rounded-pill bg-accent" />
            Keep your delivery details ready at checkout.
          </li>
          <li className="flex gap-3">
            <span className="mt-1 size-1.5 shrink-0 rounded-pill bg-accent" />
            Follow every order from Pending through Completed.
          </li>
          <li className="flex gap-3">
            <span className="mt-1 size-1.5 shrink-0 rounded-pill bg-accent" />
            One password, no marketing email unless you ask.
          </li>
        </ul>
        <p className="mt-10 text-xs text-paper/50">
          <Link to="/products" className="underline underline-offset-4 hover:text-paper">
            Continue browsing the collection
          </Link>
        </p>
      </aside>

      {/* min-w-0 keeps the dial-code select intrinsic width from widening the grid track past the viewport. */}
      <section className="order-1 min-w-0 lg:order-2">
        <div className="rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
          {children}
        </div>
        {footer ? <div className="mt-5 text-center text-sm text-muted">{footer}</div> : null}
      </section>
    </div>
  );
}
