import { Link, useParams } from "react-router-dom";
import { INFO_ARTICLES } from "../../lib/info-content";
import {
  calloutClass,
  cx,
  EmptyState,
  Eyebrow,
  linkClass,
  PROSE_SHELL,
  proseTextClass,
} from "../../components/ui";

export function InfoPage() {
  const { slug = "" } = useParams();
  const article = INFO_ARTICLES[slug];

  if (!article) {
    return (
      <div className={PROSE_SHELL}>
        <EmptyState
          title="Page not found"
          description="That support or studio page does not exist."
          action={
            <Link to="/" className={cx("inline-flex min-h-11 items-center text-sm font-medium text-ink", linkClass)}>
              Back to the store
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <article className={PROSE_SHELL}>
      <header className="space-y-3">
        <Eyebrow>{article.eyebrow}</Eyebrow>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">{article.title}</h1>
        <p className="text-base leading-relaxed text-ink-soft">{article.intro}</p>
      </header>

      <div className="mt-10 space-y-8">
        {article.sections.map((section) => (
          <section key={section.heading} className="border-t border-line pt-6">
            <h2 className="font-display text-xl leading-snug sm:text-2xl">{section.heading}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph} className={cx("mt-3", proseTextClass)}>
                {paragraph}
              </p>
            ))}
            {section.list ? (
              <ul className="mt-4 space-y-2.5">
                {section.list.map((entry) => (
                  <li key={entry} className={cx("flex gap-3", proseTextClass)}>
                    <span className="mt-[0.55rem] size-1 shrink-0 rounded-pill bg-accent" />
                    {entry}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      <aside className={cx(calloutClass, "mt-12")}>
        <p className="font-display text-lg">Still stuck?</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          Write to{" "}
          <a href="mailto:hello@monodesk.ph" className={linkClass}>
            hello@monodesk.ph
          </a>{" "}
          or call +63 2 8555 0143, Monday to Friday.
        </p>
        <Link
          to="/track-order"
          className={cx("mt-3 inline-flex min-h-11 items-center text-sm font-medium text-ink sm:min-h-0", linkClass)}
        >
          Track an order
        </Link>
      </aside>
    </article>
  );
}
