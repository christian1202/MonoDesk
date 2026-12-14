import { Link } from "react-router-dom";
import { Button, Eyebrow } from "../../components/ui";

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-[720px] flex-col items-start gap-5 px-4 py-24 sm:px-6">
      <Eyebrow>404</Eyebrow>
      <h1 className="text-4xl">This page moved off the desk.</h1>
      <p className="max-w-md text-sm leading-relaxed text-muted">
        The link may be old, or the product may have been retired. The collection and your cart are still where you
        left them.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link to="/">
          <Button>Back home</Button>
        </Link>
        <Link to="/products">
          <Button variant="secondary">Browse the collection</Button>
        </Link>
      </div>
    </div>
  );
}
