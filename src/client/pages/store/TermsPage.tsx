import { Link } from "react-router-dom";
import { calloutClass, cx, Eyebrow, linkClass, PROSE_SHELL, proseTextClass } from "../../components/ui";

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "1. About these terms",
    body: [
      "These terms govern your use of the MonoDesk storefront and your orders placed through it. MonoDesk is a fictional store built as a Cloudflare Workers assessment: no real payments are collected, no goods are shipped and no money changes hands. By browsing, creating an account or placing an order you accept the terms below, which are written as if the store were trading in earnest.",
    ],
  },
  {
    title: "2. Accounts and passwords",
    body: [
      "You may browse, review products and check out as a guest. An account is optional and stores your name, email address, phone number, delivery country and delivery address so checkout is quicker and your order history stays in one place.",
      "Choose a password that meets the rule shown on the form: at least eight characters, one lowercase letter, one uppercase letter, one number and one symbol. Keep it private. You are responsible for activity under your account, and you should tell us at hello@monodesk.ph if you believe it has been accessed without your permission.",
      "We never ask for your password over email. The store only stores a salted PBKDF2 hash of it and can never recover the original.",
    ],
  },
  {
    title: "3. Orders, prices and stock",
    body: [
      "Prices are shown in Philippine pesos and include VAT where applicable. An order is accepted only when we confirm it; placing it reserves the stock you selected immediately and freezes the product names, prices and quantities on that order.",
      "If an item sells out or the price changes between adding it to your cart and paying, checkout shows you the current position before you place the order. We may cancel an order and restore the stock if it cannot be fulfilled.",
      "Orders can be tracked with the order number and the email address used at checkout, or from your account when you are signed in.",
    ],
  },
  {
    title: "4. Payment",
    body: [
      "Inside the Philippines you may pay by cash on delivery, e-wallet (GCash or Maya), or bank transfer. For deliveries outside the Philippines only bank transfer is offered, because cash on delivery and local e-wallets are domestic rails. We send payment details with your order confirmation.",
      "This demo collects no payment details online. Never send card numbers, one-time passwords or banking credentials to us by email or chat.",
    ],
  },
  {
    title: "5. Shipping and delivery",
    body: [
      "We ship from our Makati warehouse to 61 countries. Orders inside the Philippines usually arrive in 2 to 5 working days; international orders usually take 5 to 10 working days after dispatch. These are estimates, not guarantees, and customs clearance can add time.",
      "Metro Manila delivery is free on orders over PHP 2,000. Import duties, taxes and customs brokerage for international orders are the recipient's responsibility. The phone number you provide is used for delivery updates only.",
    ],
  },
  {
    title: "6. Promo codes",
    body: [
      "Promo codes can lower the order subtotal by a fixed peso amount or a percentage, and some require a minimum subtotal or have a limited number of uses. Only one code can be used per order. The discount is recalculated by the server whenever your cart or delivery country changes, so the total shown at checkout is the total that is charged.",
      "Codes cannot be exchanged for cash, are not transferable, and may be withdrawn or changed at any time. If a code is fully redeemed while you are checking out, the order is refused and your cart is left intact so you can remove the code or try another.",
      "Shown codes (WELCOME10 and STUDY15) are demo promotions seeded for this build. DESK250 is a private code shared by email in the demo scenario.",
    ],
  },
  {
    title: "7. Returns and care",
    body: [
      "Unused items in their original packaging can be returned within 30 days of delivery. Contact us first at hello@monodesk.ph and we will explain how to send the item back. We do not currently have a self-service return flow in this demo.",
      "Day-to-day care is simple: wipe wooden and metal pieces with a dry cloth, and keep solvents away from walnut, brass and aluminium. Spare parts are stocked for every product we have shipped.",
    ],
  },
  {
    title: "8. Reviews and other user content",
    body: [
      "You can publish a review with a name, a one-to-five star rating, a headline and the text. Reviews appear immediately, so write only what you would say in front of a customer. We remove reviews that are unlawful, abusive, misleading, spam, or that reveal another person's personal details, and we may reword an obviously mislabelled case only with your permission.",
      "Seeded reviews on this demo store are fictional examples supplied with the seed script, not real customer opinions. By submitting a review you allow us to display it on the product page and keep it until you or we remove it. For the review moderation rules see our contact page.",
    ],
  },
  {
    title: "9. Privacy",
    body: [
      "We store what the store needs to run: your account details and password hash, your orders and their items, your reviews, and a session cookie that keeps you signed in. Session cookies are signed, HttpOnly and Secure on the live site. We use no third-party analytics or advertising cookies, and we do not sell personal data.",
      "Order tracking needs your order number and the email used at checkout, so keep that email accurate. To ask for a copy or deletion of your account data, contact hello@monodesk.ph.",
    ],
  },
  {
    title: "10. Liability and governing law",
    body: [
      "The store is a demonstration and is provided as it is, without warranties. To the extent permitted by law we are not liable for indirect or consequential loss arising from use of the site or from a demo order that is never fulfilled.",
      "These terms are written against the law of the Republic of the Philippines, and any dispute would be brought before the courts of Makati City. If any clause is found unenforceable the rest continues to apply.",
    ],
  },
  {
    title: "11. Questions and contact",
    body: [
      "For anything about an order, a return, a review or these terms, email hello@monodesk.ph or write to MonoDesk Studio, Unit 4B, Warehouse 8, 1188 Chino Roces Avenue, Makati City, Metro Manila 1231. We answer within two working days.",
    ],
  },
];

export function TermsPage() {
  return (
    <div className={PROSE_SHELL}>
      <header className="space-y-3">
        <Eyebrow>Legal</Eyebrow>
        <h1 className="font-display text-3xl leading-tight sm:text-4xl">Terms & Conditions</h1>
        <p className="max-w-2xl text-base leading-relaxed text-ink-soft">
          The house rules for shopping, accounts, reviews and promo codes on MonoDesk. Last updated 14 December 2026.
          This is a fictional demo store, and that is stated plainly where it matters.
        </p>
      </header>

      <div className="mt-10 space-y-8">
        {SECTIONS.map((section) => (
          <section key={section.title} className="border-t border-line pt-6">
            <h2 className="font-display text-xl leading-snug sm:text-2xl">{section.title}</h2>
            <div className="mt-3 space-y-3">
              {section.body.map((paragraph) => (
                <p key={paragraph.slice(0, 40)} className={proseTextClass}>
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <aside className={cx(calloutClass, "mt-12 text-sm leading-relaxed text-ink-soft")}>
        Related pages:{" "}
        <Link to="/support/shipping-returns" className={cx("font-medium text-ink", linkClass)}>
          Shipping and returns
        </Link>
        {" · "}
        <Link to="/support/contact" className={cx("font-medium text-ink", linkClass)}>
          Contact us
        </Link>
      </aside>
    </div>
  );
}
