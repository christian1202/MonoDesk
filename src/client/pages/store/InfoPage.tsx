import { Link, useParams } from "react-router-dom";
import { INFO_ARTICLES } from "../../lib/info-content";
import { EmptyState } from "../../components/ui";

export function InfoPage() {
  const { slug = "" } = useParams();
  const article = INFO_ARTICLES[slug];

  if (!article) {
    return (
      <div className="mx-auto max-w-[800px] px-4 py-16 sm:px-6">
        <EmptyState
          title="Page not found"
          description="That support or studio page does not exist."
          action={
            <Link to="/" className="text-sm font-medium underline underline-offset-4">
              Back to the store
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <article className="mx-auto max-w-[820px] px-4 py-12 sm:px-6 lg:py-16">
      <p className="text-[11px] uppercase tracking-[0.22em] text-muted">{article.eyebrow}</p>
      <h1 className="mt-3 font-display text-3xl leading-tight sm:text-4xl">{article.title}</h1>
      <p className="mt-4 text-base leading-relaxed text-ink-soft">{article.intro}</p>

      <div className="mt-10 space-y-10">
        {article.sections.map((section) => (
          <section key={section.heading} className="border-t border-line pt-6">
            <h2 className="font-display text-xl">{section.heading}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-sm leading-relaxed text-muted">
                {paragraph}
              </p>
            ))}
            {section.list ? (
              <ul className="mt-4 space-y-2">
                {section.list.map((entry) => (
                  <li key={entry} className="flex gap-3 text-sm leading-relaxed text-muted">
                    <span className="mt-2 size-1 shrink-0 rounded-pill bg-accent" />
                    {entry}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      <div className="mt-12 rounded-panel border border-line bg-surface p-6">
        <p className="font-display text-lg">Still stuck?</p>
        <p className="mt-2 text-sm text-muted">
          Write to{" "}
          <a href="mailto:hello@monodesk.ph" className="underline underline-offset-4">
            hello@monodesk.ph
          </a>{" "}
          or call +63 2 8555 0143, Monday to Friday.
        </p>
        <Link to="/track-order" className="mt-3 inline-block text-sm font-medium underline underline-offset-4">
          Track an order
        </Link>
      </div>
    </article>
  );
}
