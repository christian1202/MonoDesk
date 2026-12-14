# MonoDesk UX consistency spec

Audited against: `src/client/components/ui.tsx`, `src/client/index.css`, `src/client/components/AuthLayout.tsx`,
`src/client/pages/store/{Login,Register,Checkout,Cart,Products,Product,Account,TrackOrder}Page.tsx`,
`src/client/components/{SiteHeader,SiteFooter,ProductCard,QuantityStepper,admin}.tsx`,
`src/shared/schemas.ts`, `src/client/lib/info-content.ts`, `scripts/{catalog-data.ts,seed.ts,render-products.py,ui-check.mjs}`.

Stack facts that constrain the answers: Tailwind v4 (`@theme` in `src/client/index.css`), React 19, Vite 7,
Hono + D1 + drizzle, zod v4, no UI kit, no font files, no phone library, 27 products × 3 images = 81 webp (1.1 MB).

---

## 1. Why the boxes do not match (root cause)

Two independent systems exist today:

| Role | Radius in code | Border colour |
|---|---|---|
| Inputs / textarea (`ui.tsx:10,13`) | `rounded-xl` 12px | `--color-line-strong` #cdc6b6 |
| Buttons (`ui.tsx:49`) | `rounded-full` | none (primary) / `line-strong` (secondary) |
| Cards, tiles, alerts | mix of `rounded-sm` 4px, `rounded-2xl` 16px, `rounded-3xl` 24px | `--color-line` #e3dfd5 |
| Payment-method boxes (`CheckoutPage.tsx:220-223`) | `rounded-sm` | `--color-line` ← interactive box with a surface border |
| QuantityStepper (`QuantityStepper.tsx:15`) | `rounded-sm` | `line-strong` |

Counted across `src`: `rounded-sm` 33, `rounded-full` 18, `rounded-3xl` 11, `rounded-2xl` 7, `rounded-xl` 3 — five radii for three roles.
The login card is `rounded-3xl border-line` (`AuthLayout.tsx:45`) sitting above `rounded-xl border-line-strong` inputs
and a `rounded-full` button: three box treatments on one screen. That is the reported defect.

**Decision.** Two radii for boxes, one for surfaces, pill only for non-interactive chips.

## 2. Tokens — replace the `@theme` block in `src/client/index.css:3-16`

```css
@theme {
  --color-paper: #f7f5f0;
  --color-paper-deep: #efece3;
  --color-surface: #ffffff;
  --color-ink: #17181a;
  --color-ink-soft: #3a3c40;
  --color-muted: #6d7076;
  --color-line: #e3dfd5;
  --color-line-strong: #cdc6b6;
  --color-accent: #a4783f;
  --color-accent-soft: #f3ebdd;
  --color-danger: #7c3a34;
  --color-danger-border: #e0c4bf;
  --color-success: #3a6335;
  --color-warning: #7a5a20;

  /* box radii — the only three, plus pill for chips */
  --radius-control: 10px;   /* every input, select, textarea, button, stepper, radio card */
  --radius-surface: 14px;   /* cards, tiles, alerts, thumbnails, dropdowns, admin cards */
  --radius-panel: 20px;     /* page-level panels: auth card, cart/checkout summary, info article, empty state */
  --radius-pill: 9999px;    /* badges, avatars, count chips, progress dots only */

  --shadow-card: 0 1px 2px rgba(23, 24, 26, 0.04);
  --shadow-panel: 0 18px 50px -30px rgba(23, 24, 26, 0.45);
  --shadow-pop: 0 24px 60px -32px rgba(23, 24, 26, 0.5);

  --breakpoint-xs: 26rem;   /* 416px — enables xs: for 430px phones */

  --font-display: Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", "Noto Serif", serif;
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
}
```

Tailwind v4 turns these into `rounded-control`, `rounded-surface`, `rounded-panel`, `rounded-pill`, `xs:` variants.

**Border rules (no exceptions):**

| Element class | Border | Radius |
|---|---|---|
| Surface / card / tile / thumbnail | `1px solid var(--color-line)` | `rounded-surface` |
| Page panel | `1px solid var(--color-line)` | `rounded-panel` |
| Interactive control (input, select, textarea, button-secondary, stepper, radio card, thumb button) | `1px solid var(--color-line-strong)` | `rounded-control` |
| Selected / active | `1px solid var(--color-ink)` | `rounded-control` |
| Focus-visible | `1px solid var(--color-accent)` + `ring-[3px] ring-accent/20` | — |
| Invalid | `1px solid #b3443a` + `ring-[3px] ring-[#b3443a]/15` | — |

All borders stay 1px. Delete every `border-2` and every ad-hoc `shadow-[...]` (two remain: `--shadow-panel`, `--shadow-pop`),
including the primary-button glow at `ui.tsx:19` — the CTA becomes flat `bg-ink`.

## 3. Control classes — replace `ui.tsx:9-29`

```ts
const CONTROL =
  "w-full rounded-control border border-line-strong bg-surface text-base text-ink outline-none " +
  "transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted/70 " +
  "hover:border-ink/30 focus:border-accent focus:ring-[3px] focus:ring-accent/20 " +
  "disabled:cursor-not-allowed disabled:bg-paper-deep disabled:text-muted " +
  "sm:text-sm";

export const inputClass = `h-11 ${CONTROL} px-3.5`;
export const textareaClass = `min-h-28 ${CONTROL} px-3.5 py-3 leading-relaxed`;
export const selectClass =
  `h-11 ${CONTROL} cursor-pointer appearance-none pl-3.5 pr-10 bg-no-repeat ` +
  "bg-[url('data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'8\' viewBox=\'0 0 12 8\'><path d=\'M1 1.5 6 6.5l5-5\' fill=\'none\' stroke=\'%236d7076\' stroke-width=\'1.5\' stroke-linecap=\'round\'/></svg>')] " +
  "bg-[position:right_0.875rem_center]";
export const invalidClass = "border-[#b3443a] hover:border-[#b3443a] focus:border-[#b3443a] focus:ring-[#b3443a]/15";
```

`text-base sm:text-sm` is mandatory: iOS Safari auto-zooms any focused input below 16px. Every input today is 14px
(`text-sm`), so every phone keystroke zooms the page — the single worst phone bug on the site.

Buttons (`ui.tsx:18-29`) become:

```ts
const BUTTON_VARIANTS = {
  primary: "bg-ink text-paper hover:bg-ink-soft",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink/40 hover:bg-paper-deep",
  ghost: "text-ink hover:bg-paper-deep",
  danger: "border border-[#d8b6b0] bg-[#f8ecea] text-[#7c3a34] hover:bg-[#f3dedb]",
};
const BUTTON_SIZES = {
  sm: "h-9 px-3.5 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-[15px]",
};
// base: replace "rounded-full" with "rounded-control", add
// "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
```

Min height 40px (sm); the phone-only full-width Add button in §9.1 gives the 44px target where it matters.

## 4. Radius migration — file:line → new class

| # | Site | Now | Change to |
|---|---|---|---|
| 1 | `ui.tsx:9-13` inputs/textarea | `rounded-xl` | `rounded-control` (via CONTROL) |
| 2 | `ui.tsx:49` Button base | `rounded-full` | `rounded-control` |
| 3 | `ui.tsx:171` Alert | `rounded-2xl` | `rounded-surface` |
| 4 | `ui.tsx:206` EmptyState | `rounded-3xl`, `border-dashed border-line-strong` | `rounded-panel`, `border-line` |
| 5 | `ui.tsx:215` Skeleton | `rounded-xl` | `rounded-surface` |
| 6 | `AuthLayout.tsx:19` brand aside | `rounded-3xl` | `rounded-panel` |
| 7 | `AuthLayout.tsx:45` form card | `rounded-3xl border-line` | `rounded-panel border-line` |
| 8 | `CheckoutPage.tsx:220-223` payment card | `rounded-sm border` + `border-line`/`border-ink` | `rounded-control border-line-strong`, selected `border-ink bg-accent-soft` |
| 9 | `CheckoutPage.tsx:247` order summary | `rounded-sm` | `rounded-panel` |
| 10 | `CartPage.tsx:119` cart thumb | `rounded-sm border-line` | `rounded-surface` |
| 11 | `CartPage.tsx:182` summary card | `rounded-sm` | `rounded-panel` |
| 12 | `QuantityStepper.tsx:15` | `rounded-sm` | `rounded-control`; inner input `border-x border-line-strong` stays |
| 13 | `ProductCard.tsx:19` image frame | `rounded-2xl` | `rounded-surface` |
| 14 | `ProductsPage.tsx:160` sort select | `inputClass` | `selectClass` |
| 15 | `ProductsPage.tsx:184` mobile sort | `h-9 rounded-sm border-line-strong px-2 text-xs` | `selectClass h-10 text-xs` |
| 16 | `ProductsPage.tsx:131,144` shelf buttons | `rounded-sm` | `rounded-control` |
| 17 | `ProductPage.tsx:145` gallery frame | `rounded-sm` | `rounded-surface` |
| 18 | `ProductPage.tsx:178` thumb button | `rounded-sm` | `rounded-control` |
| 19 | `HomePage.tsx:98,115,154,227` tiles | `rounded-3xl`/`rounded-2xl` | `rounded-panel`/`rounded-surface` |
| 20 | `AccountPage.tsx:124,161,194` sections | `rounded-3xl` | `rounded-panel` |
| 21 | `TrackOrderPage.tsx:44,76` | `rounded-3xl` | `rounded-panel` |
| 22 | `admin.tsx:43` StatCard, `:58` TableShell, `:101` Card | `rounded-sm` | `rounded-surface` |
| 23 | `SiteHeader.tsx:81,85,108,116,126` nav/user/cart/menu | `rounded-full` | `rounded-control`; keep pill on the 32px avatar (`:82`) and cart count chip (`:119`) |
| 24 | `SiteHeader.tsx:85` dropdown | `rounded-2xl` | `rounded-surface` + `shadow-pop` |

Keep `rounded-pill` only at: `StatusBadge` (ui.tsx:94), cart count chip (SiteHeader:119), avatars (SiteHeader:82, AccountPage:109),
progress bars (TrackOrderPage:104), bullet dots (AuthLayout:25).

## 5. Auth forms — confirm password + strength meter

### 5.1 Shared rule module (new) `src/shared/password.ts`

Single source of truth for client meter and server zod — they can never drift.

```ts
export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters",            test: (v: string) => v.length >= 8 },
  { id: "lower",  label: "One lowercase letter",             test: (v: string) => /[a-z]/.test(v) },
  { id: "upper",  label: "One uppercase letter",             test: (v: string) => /[A-Z]/.test(v) },
  { id: "digit",  label: "One number",                       test: (v: string) => /[0-9]/.test(v) },
  { id: "symbol", label: "One symbol (! @ # $ % & * ?)",     test: (v: string) => /[^A-Za-z0-9\s]/.test(v) },
] as const;

export type PasswordRuleId = (typeof PASSWORD_RULES)[number]["id"];

/** 0 = empty, 1 = weak, 2 = fair, 3 = strong, 4 = very strong. */
export function passwordScore(value: string): 0 | 1 | 2 | 3 | 4 {
  if (!value) return 0;
  const met = PASSWORD_RULES.filter((r) => r.test(value)).length;
  if (value.length < 8) return 1;
  if (met <= 2) return 1;
  if (met === 3) return 2;
  if (met === 4) return 3;
  return 4;
}

export const PASSWORD_LABELS = ["", "Weak", "Fair", "Strong", "Very strong"] as const;
export const PASSWORD_COLORS = ["", "#b3443a", "#b07b22", "#a4783f", "#3f6b52"] as const;
```

### 5.2 Server policy — `src/shared/schemas.ts:98-103`

```ts
const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(200, "Password is too long")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/[0-9]/, "Include a number")
  .regex(/[^A-Za-z0-9\s]/, "Include a symbol, for example ! or #");
```

Symbol test excludes whitespace on purpose. Stored hashes are unaffected (login only checks `min(1)`), so
`qa.customer@monodesk.demo` still signs in. But fresh registration in `scripts/ui-check.mjs:10,48` uses
`DeskCustomer2026` (no symbol) — change both to `DeskCustomer2026!` and regenerate the seed hash with
`npm run hash:password -- "DeskCustomer2026!"` for the `scripts/seed.ts:72` literal.

### 5.3 Meter states

| Score | Bar width | Colour | Label | Rule chips |
|---|---|---|---|---|
| 0 (empty) | 0% | — | hidden | hidden (field shows hint only) |
| 1 | 25% | `#b3443a` | Weak | shown, failed chips muted |
| 2 | 50% | `#b07b22` | Fair | shown |
| 3 | 75% | `#a4783f` | Strong | shown |
| 4 | 100% | `#3f6b52` | Very strong | shown, all 5 ticked |

Geometry: track `h-1 rounded-pill bg-paper-deep`; fill `h-1 rounded-pill transition-[width,background-color] duration-200`;
4 discrete 25% segments with `gap-1` (each segment its own `rounded-pill` div, filled or `bg-paper-deep`) — segments beat a
smooth bar because the user can count progress.

### 5.4 Component (new) `src/client/components/PasswordStrength.tsx`

```tsx
import { PASSWORD_COLORS, PASSWORD_LABELS, PASSWORD_RULES, passwordScore } from "../../shared/password";
import { cx } from "./ui";

export function PasswordStrength({ value, id = "password-rules" }: { value: string; id?: string }) {
  const score = passwordScore(value);
  if (!value) return null;
  return (
    <div className="space-y-2 pt-1" id={id}>
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {[1, 2, 3, 4].map((step) => (
            <span
              key={step}
              className={cx("h-1 flex-1 rounded-pill transition-colors duration-200", step > score && "bg-paper-deep")}
              style={step <= score ? { backgroundColor: PASSWORD_COLORS[score] } : undefined}
            />
          ))}
        </div>
        <span className="w-20 text-right text-xs font-medium" style={{ color: PASSWORD_COLORS[score] }} aria-live="polite">
          {PASSWORD_LABELS[score]}
        </span>
      </div>
      <ul className="grid grid-cols-1 gap-1 text-xs xs:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(value);
          return (
            <li key={rule.id} className={cx("flex items-center gap-1.5", met ? "text-[#3f6b52]" : "text-muted")}>
              <span aria-hidden="true">{met ? "✓" : "○"}</span>
              {rule.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
```

### 5.5 Field wiring — `RegisterPage.tsx`, `ResetPasswordPage.tsx`, `AccountPage.tsx:176`

- Label `Password`; `aria-describedby="password-rules"`; **drop** the static `hint="At least 8 characters, with a letter and a number."`
  (`RegisterPage.tsx:101`, `AccountPage.tsx:176`) — the meter replaces it, saving 2 lines of block height on phones.
- New field directly under it: label `Confirm password`, `htmlFor="confirmPassword"`, `type="password"`,
  `autoComplete="new-password"`, `inputMode="text"`, `spellCheck={false}`, class `cx(inputClass, mismatch && invalidClass)`.
- State: `const [confirm, setConfirm] = useState("")`; `const mismatch = confirm.length > 0 && confirm !== form.password`.
- Error text (exact): `Passwords do not match.` — rendered through `<Field error>`, shown once `confirm.length >= password.length`
  or on blur, never while still typing the first characters.
- Submit: do **not** disable the button (keeps it predictable); block submit when `!rulesMet || mismatch` and set
  `errors.password = "Your password does not meet every rule yet."`.
- Client-side, `inputMode="tel"` on phone, `autoComplete` values per §6.

## 6. International shipping (country + any phone number)

Everything today is PH-only: one free-text `deliveryAddress` textarea (`CheckoutPage.tsx:187-197`), a PH placeholder
`+63 917 555 0143` (`CheckoutPage.tsx:177`, `RegisterPage.tsx:124`, `AccountPage.tsx:143`), and a digit-only regex
`schemas.ts:31-37`. No country is stored on either table.

### 6.1 Data — new migration `migrations/0004_international.sql`

```sql
ALTER TABLE orders ADD COLUMN delivery_country TEXT NOT NULL DEFAULT 'PH';
ALTER TABLE users  ADD COLUMN delivery_country TEXT;
CREATE INDEX idx_orders_country ON orders (delivery_country);
```

Mirror in `src/server/db/schema.ts` (`deliveryCountry: text("delivery_country")` on both tables; `.notNull().default("PH")` on orders),
`src/shared/dto.ts` (`deliveryCountry: string` on `OrderDetail` near line 91; `string | null` on `AccountUser` near line 140),
`src/server/services/orders.ts:192-193` and `:316-317`, `src/server/services/accounts.ts:64-65,158-159`.

### 6.2 Country table (new) `src/shared/countries.ts`

```ts
export interface Country { code: string; name: string; dial: string; nsnMin: number; nsnMax: number; example: string }
export const COUNTRIES: Country[] = [ /* 61 rows, sorted by name */ ];
export const DEFAULT_COUNTRY = "PH";
export const byCode = (code: string) => COUNTRIES.find((c) => c.code === code) ?? COUNTRIES.find((c) => c.code === "PH")!;
```

Rows (`code | name | dial | nsnMin | nsnMax | example`):

`AE United Arab Emirates 971 9 9 50 123 4567` · `AR Argentina 54 10 11 11 2345 6789` · `AT Austria 43 9 11 664 123 4567` ·
`AU Australia 61 9 9 412 345 678` · `BD Bangladesh 880 10 10 1712 345678` · `BE Belgium 32 9 9 470 12 34 56` ·
`BH Bahrain 973 8 8 3612 3456` · `BR Brazil 55 10 11 11 91234 5678` · `CA Canada 1 10 10 416 555 0132` ·
`CH Switzerland 41 9 9 78 123 45 67` · `CL Chile 56 9 9 9 6123 4567` · `CN China 86 11 11 138 0013 8000` ·
`CO Colombia 57 10 10 300 123 4567` · `CZ Czechia 420 9 9 601 123 456` · `DE Germany 49 10 11 1512 3456789` ·
`DK Denmark 45 8 8 20 12 34 56` · `EG Egypt 20 10 10 100 123 4567` · `ES Spain 34 9 9 612 34 56 78` ·
`FI Finland 358 9 10 40 123 4567` · `FR France 33 9 9 6 12 34 56 78` · `GB United Kingdom 44 10 10 7400 123456` ·
`GH Ghana 233 9 9 24 123 4567` · `GR Greece 30 10 10 691 234 5678` · `HK Hong Kong 852 8 8 9123 4567` ·
`HU Hungary 36 9 9 20 123 4567` · `ID Indonesia 62 9 12 812 3456 7890` · `IE Ireland 353 9 9 85 123 4567` ·
`IL Israel 972 9 9 50 123 4567` · `IN India 91 10 10 98765 43210` · `IT Italy 39 9 11 312 345 6789` ·
`JP Japan 81 10 10 90 1234 5678` · `KE Kenya 254 9 9 712 345678` · `KR South Korea 82 10 10 10 1234 5678` ·
`KW Kuwait 965 8 8 500 12345` · `LK Sri Lanka 94 9 9 71 234 5678` · `MA Morocco 212 9 9 612 345678` ·
`MX Mexico 52 10 10 55 1234 5678` · `MY Malaysia 60 9 10 12 345 6789` · `NG Nigeria 234 10 10 802 123 4567` ·
`NL Netherlands 31 9 9 6 12345678` · `NO Norway 47 8 8 4012 3456` · `NP Nepal 977 10 10 984 1234567` ·
`NZ New Zealand 64 8 10 21 123 4567` · `OM Oman 968 8 8 9212 3456` · `PE Peru 51 9 9 912 345 678` ·
`PH Philippines 63 10 10 917 555 0143` · `PK Pakistan 92 10 10 300 1234567` · `PL Poland 48 9 9 512 345 678` ·
`PT Portugal 351 9 9 912 345 678` · `QA Qatar 974 8 8 3312 3456` · `RO Romania 40 9 9 712 345 678` ·
`RU Russia 7 10 10 912 345 67 89` · `SA Saudi Arabia 966 9 9 50 123 4567` · `SE Sweden 46 9 10 70 123 45 67` ·
`SG Singapore 65 8 8 9123 4567` · `SK Slovakia 421 9 9 902 123 456` · `TH Thailand 66 9 9 81 234 5678` ·
`TR Türkiye 90 10 10 532 123 4567` · `TW Taiwan 886 9 9 912 345 678` · `UA Ukraine 380 9 9 50 123 4567` ·
`US United States 1 10 10 415 555 0132` · `VN Vietnam 84 9 10 91 234 5678` · `ZA South Africa 27 9 9 82 123 4567`

### 6.3 Phone helpers (new) `src/shared/phone.ts`

```ts
export function toE164(dial: string, national: string): string {
  return "+" + dial.replace(/\D/g, "") + national.replace(/\D/g, "").replace(/^0+/, "");
}
/** Live, non-blocking: digits only, add the country example when the length is off. */
export function phoneError(country: Country, national: string): string | null {
  const digits = national.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return "Enter a phone number";
  if (digits.length < country.nsnMin || digits.length > country.nsnMax)
    return `${country.name} numbers need ${country.nsnMin === country.nsnMax ? country.nsnMin : country.nsnMin + "–" + country.nsnMax} digits, e.g. ${country.example}`;
  return null;
}
/** Stored E.164 → display. 10-digit national numbers group 3-3-4, otherwise in threes. */
export function formatPhoneDisplay(e164: string): string { /* as specced */ }
```

Server schema (`schemas.ts:31-37`) becomes:

```ts
export const contactNumberSchema = z
  .string()
  .trim()
  .transform((v) => "+" + v.replace(/\D/g, ""))
  .refine((v) => /^\+\d{8,15}$/.test(v), "Enter a phone number with 8 to 15 digits, including the country code");
export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => COUNTRIES.some((c) => c.code === v), "Choose a country we ship to");
```

`checkoutSchema` gains `deliveryCountry: countryCodeSchema`; `registerSchema` and `updateProfileSchema` gain
`deliveryCountry: countryCodeSchema.optional()`; `optionalContact` (`schemas.ts:105-110`) reuses the same transform + refine,
without the required part.

### 6.4 UI treatment

**Checkout, Delivery fieldset** (`CheckoutPage.tsx:184-210`) — insert above the address textarea:

```tsx
<Field label="Country" htmlFor="deliveryCountry" required error={errors.deliveryCountry}>
  <select id="deliveryCountry" name="deliveryCountry" autoComplete="country" className={selectClass}
          value={form.deliveryCountry} onChange={(e) => update("deliveryCountry", e.target.value)}>
    {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
  </select>
</Field>
```

Address placeholder (exact): `Street address, city, state or province, postal code`.
Address hint (exact): `We print this on the parcel, so include the postal code.`

**Phone control, used identically in Checkout, Register and Account** — one fused group, dial code left:

```tsx
<div className="flex">
  <select aria-label="Country calling code" autoComplete="tel-country-code"
          className={cx(selectClass, "w-[6.75rem] shrink-0 rounded-r-none pl-3 pr-7")}
          value={phoneCountry} onChange={(e) => setPhoneCountry(e.target.value)}>
    {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.code} +{c.dial}</option>)}
  </select>
  <input id="contactNumber" name="contactNumber" type="tel" inputMode="tel" autoComplete="tel-national"
         className={cx(inputClass, "rounded-l-none", error && invalidClass)}
         placeholder={byCode(phoneCountry).example}
         value={national} onChange={(e) => setNational(e.target.value)} onBlur={...} />
</div>
```

- `phoneCountry` initialises from `deliveryCountry` and follows it until the user edits the dial code (one `useRef` flag).
- Submitted value: `toE164(dial, national)` → `+14155550132`.
- Field label: `Phone number` (was "Mobile number" in `RegisterPage.tsx:116` and `AccountPage.tsx:137`).
- Hint in Register (exact): `Any country. Used for delivery updates only.`
- Invalid state comes from `phoneError`, not from a charset regex — letters are simply stripped, so pasting `+1 (415) 555-0132` works.
- Display side: `formatPhoneDisplay(order.contactNumber)` in `ConfirmationPage`, `TrackOrderPage`, `AdminOrderDetailPage`, `AdminCustomersPage`.

### 6.5 Payment availability by country

Cross-border orders cannot be cash-on-delivery. In `CheckoutPage`:

```ts
const payments: PaymentMethod[] = form.deliveryCountry === "PH"
  ? PAYMENT_METHODS
  : PAYMENT_METHODS.filter((m) => m === "Bank Transfer");
```

When `deliveryCountry !== "PH"`, show under the payment fieldset (exact copy):
`International orders are paid by bank transfer; we send the details with the order confirmation.`

Server enforcement in `src/server/services/orders.ts` before insert — 422 with field error `paymentMethod`:
`"Cash on delivery and e-wallets are only available inside the Philippines."`

### 6.6 Copy changes (exact strings)

| File:line | Now | Replace with |
|---|---|---|
| `SiteHeader.tsx:52` | Free Metro Manila delivery over PHP 2,000 · Ships in two working days | Free PH delivery over PHP 2,000 · We ship worldwide |
| `HomePage.tsx:84` | Metro Manila, 2 days | PH 2–5 days · Worldwide 5–10 |
| `ProductPage.tsx:248` | Metro Manila in 2 days, provincial in 3 to 5. | Philippines in 2–5 days · Worldwide 5–10 days. |
| `ProductPage.tsx:252` | Cash on delivery, e-wallet, or bank transfer. | PH: cash, e-wallet, bank · International: bank transfer. |
| `SiteFooter.tsx:27` | (no change) | — |
| `info-content.ts:23-28` | 4 domestic rows | keep 3 domestic rows, then add: `United States and Canada: 6–10 working days, PHP 1,850 flat, duties unpaid.` / `United Kingdom and European Union: 7–12 working days, PHP 2,100 flat, duties unpaid.` / `Australia and New Zealand: 6–10 working days, PHP 1,950 flat.` / `Japan, Korea, Singapore, Malaysia, Hong Kong, Taiwan: 4–7 working days, PHP 1,250 flat.` / `Rest of world: 8–14 working days, PHP 2,400 flat.` |
| `info-content.ts:39-40` | Returns paragraph | append: `International returns are charged at cost; write first and we will quote the label.` |

## 7. Catalogue: 27 → 88 items

### 7.1 Counts

| Category | Now | Add | Total |
|---|---|---|---|
| desk-accessories | 8 | +16 | 24 |
| writing-tools | 7 | +15 | 22 |
| paper-goods | 7 | +15 | 22 |
| lighting | 5 | +10 | 15 |
| **Total** | **27** | **+61** | **88** |

Ships inside the 50–100 band with a defensible shelf balance. Prices stay in centavos in a PHP 39,000–1,290,000 band;
stock 0–40 with 3–4 items at 0 so "Out of stock" still appears.

### 7.2 Images — the real cost

`scripts/render-products.py` has one hand-written drawer per slug (`DRAWERS[slug]`, line 621, 27 entries) plus a
`FOCUS[slug]` crop table (line 651). 61 new products × 3 views = **183 new webp** at ~13 KB each ≈ 2.4 MB, 1.1 MB → 3.5 MB total.

Hand-authoring 61 drawers is not viable. **Decision:** keep `DRAWERS` untouched for the existing 27, and add a declarative
fallback registry — 12 primitives composed from a per-product spec:

```python
# (shape, material, (w, h, d), props)
SPECS = {
    "mono-aluminium-laptop-stand": ("bent_plate", "alu", (0.62, 0.10, 0.30), ("laptop",)),
    "brass-task-lamp":             ("lamp_head", "brass", (0.18, 0.34, 0.18), ("base", "cable")),
    ...
}
PRIMITIVES = ["slab", "bent_plate", "cylinder", "rod", "tray", "stack",
              "sheet_stack", "dome", "notebook", "lamp_head", "cup", "box"]
```

`render_object(slug)` becomes `DRAWERS.get(slug) or lambda a, b: draw_primitive(*SPECS[slug])(a, b)`.
Each new product then costs one tuple + three alt strings, and the three views (hero / detail / scene) keep working
because `detail()` and `scene()` are geometry-agnostic (`render-products.py:698,707`). `save()` stays `quality=84, method=6`.

Run order after editing: `python3 scripts/render-products.py` → `npm run db:seed` (seed reads `PRODUCTS`, `scripts/seed.ts:27`)
→ `npm run test:ui`.

### 7.3 Copy that hardcodes the count (must be de-hardcoded)

| File:line | Now | Replace with |
|---|---|---|
| `HomePage.tsx:68` | the twenty-seven objects that do the most work on a desk | the objects that do the most work on a desk |
| `HomePage.tsx:141` | Four shelves, twenty-seven objects | Four shelves, every object we make |
| `ProductsPage.tsx:106` | Twenty-seven pieces, made in small batches. Filter by shelf, search by name, or sort by price. | Made in small batches. Filter by shelf, search by name, or sort by price. |
| `CartPage.tsx:69` | The collection is twenty-seven objects deep, so there is a starting point for any budget. | The collection runs deep enough for any budget. |

Rule: no numeral in static copy — the product count is data, and `SectionHeading` already shows `products.length`.

## 8. Typography — keep two families, restrict the serif

**Decision: the current two-family system is right; do not add a third and do not ship a webfont.** One serif for
editorial voice, one system sans for UI. That is exactly "two fonts", costs zero bytes, and cannot fail to load on a phone.

Two fixes only:

1. **Pin the serif fallback order** (Iowan Old Style exists on macOS only; Android needs an explicit `Noto Serif` before
   the generic `serif`) — already in the `@theme` block in §2, where `Georgia` is first because it exists on macOS,
   Windows, iOS and is closest in tone to Iowan.
2. **Serif is for headings only.** Today the serif leaks into UI chrome, which is what makes some screens feel
   mismatched: `EmptyState` title (`ui.tsx:207`, `font-display text-xl`), cart line names (`CartPage.tsx:126`,
   `font-display text-lg`), the avatar initials (`AccountPage.tsx:109`, `font-display text-lg`), and the auth aside h1.

| Use `--font-display` | Use `--font-sans` |
|---|---|
| page `h1`, section `h2`, card `h3` (product name) | buttons, labels, nav, body, prices |
| wordmark (`SiteHeader.tsx:58`, `SiteFooter.tsx:23`) | `EmptyState` title → `text-base font-medium` |
| admin stat numbers (`admin.tsx:50`) | cart line name → `text-[15px] font-medium` |
| stamp numerals (`HomePage.tsx:218`) | avatar initials → `text-sm font-medium` |

Numeric alignment stays `tabular-nums` on the sans — no monospace face (that would be font #3).

Field labels are also part of "friendly": change `Field` (`ui.tsx:144`) from
`text-[11px] uppercase tracking-[0.14em] text-muted` to `text-[13px] font-medium text-ink-soft` (sentence case,
no tracking). Keep uppercase 11px only for `Eyebrow` / section eyebrows and the announcement bar. On a 360px screen the
uppercase 11px labels are the least legible text on the page.

Type scale at phone width (currently `text-3xl`/`text-4xl` everywhere):

| Element | Phone | ≥640px |
|---|---|---|
| Home h1 (`HomePage.tsx:64`) | `text-[2rem] leading-[1.08]` | `sm:text-5xl lg:text-[3.4rem]` |
| SectionHeading h1/h2 (`ui.tsx:124`) | `text-xl leading-tight` | `sm:text-3xl` |
| Product h1 (`ProductPage.tsx:210`) | `text-2xl` | `sm:text-4xl` |
| Prose descriptions | `text-[15px] leading-relaxed` | `sm:text-sm` |
| Product card title (`ProductCard.tsx:36`) | `text-base` | `sm:text-lg` |

## 9. Responsive: 360–430px phones, 768–1024px tablets

Breakpoints in use after this change: `xs` 416px (new), `sm` 640px, `md` 768px, `lg` 1024px.

### 9.1 Phones 360–430px

| # | Site | Fix |
|---|---|---|
| 1 | every input/select/textarea | `text-base sm:text-sm` (§3) — kills iOS focus zoom |
| 2 | `ProductCard.tsx:43-53` footer | `flex flex-col items-stretch gap-2 sm:flex-row sm:items-end sm:justify-between`; Add button `w-full sm:w-auto` — at 360px each card is 156px wide and price + 32px button cannot share a row |
| 3 | `ProductCard.tsx:41` description | `hidden sm:block` — two lines of 12px grey per card is noise on a phone |
| 4 | `SiteHeader.tsx:55` | `h-14 sm:h-16` |
| 5 | `SiteHeader.tsx:51` announcement | `px-3 py-2 text-[10px] tracking-[0.12em] leading-tight`; copy shortened (§6.6) so it fits two lines at 360px |
| 6 | `SiteHeader.tsx:124` menu button | `size-11` (44px touch target); `size-10` elsewhere → `size-11` |
| 7 | `SiteHeader.tsx:116` cart link | label `hidden xs:inline`, count chip always visible |
| 8 | `AuthLayout.tsx:19` brand aside | `hidden lg:block` — on a phone it is a 300px dark block *after* the form; deleting it is the single biggest scroll saving on /login and /register |
| 9 | `AuthLayout.tsx:45` card | `p-5 sm:p-8` (was `p-6 sm:p-10`) |
| 10 | `CheckoutPage.tsx:272` Place order | add a phone-only sticky bar: `<div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">` containing total + full-width `Button size="lg"`; hide the in-aside button below `lg` (`hidden lg:inline-flex`); form gets `pb-24 lg:pb-0` |
| 11 | `index.html:5` | `content="width=device-width, initial-scale=1.0, viewport-fit=cover"`; `:6` `theme-color` `#f7f5f0` (it is currently `#0f172a`, a colour that exists nowhere in the palette) |
| 12 | `CartPage.tsx:149` Remove link | `-my-2 py-2` so the tap target reaches 44px |
| 13 | `CartPage.tsx:113-120` thumb | `h-20 w-24 sm:h-24 sm:w-32` — 128px image on a 360px screen crowds the name |
| 14 | `admin.tsx:58` TableShell | `-mx-4 sm:mx-0`, `rounded-none sm:rounded-surface`, first column `sticky left-0 bg-surface` |
| 15 | global | `@media (max-width: 415px) { html { font-size: 16px } }` not needed — the type scale in §8 handles it; do not add `text-size-adjust` hacks beyond the existing `index.css:20` |
| 16 | `ui.tsx:141` Field | `space-y-1.5` stays; error/hint `text-xs leading-relaxed` |

### 9.2 Tablets 768–1024px

| # | Site | Fix |
|---|---|---|
| 1 | `ProductsPage.tsx:109` | `mt-8 grid gap-6 md:grid-cols-[200px_1fr] md:gap-8` — today the filter sidebar only becomes a column at `lg`, so a 768px tablet scrolls a ~320px filter block before any product |
| 2 | `ProductsPage.tsx:197,217` | `grid-cols-2 md:grid-cols-3 lg:grid-cols-3` (unchanged count, but cards get the height from #2/#3) |
| 3 | `HomePage.tsx:61` hero | `md:grid-cols-2` — at 768 the hero is a full-width 4:3 image stacked over its own copy |
| 4 | `HomePage.tsx:149` shelves | `grid-cols-2 md:grid-cols-4` |
| 5 | `HomePage.tsx:180` featured | `sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4` |
| 6 | `ProductPage.tsx:143` | `md:grid-cols-2 md:gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14` |
| 7 | `AccountPage.tsx:123` | `md:grid-cols-[1.1fr_1fr]` |
| 8 | `CartPage.tsx:94` | `md:grid-cols-[1.5fr_0.9fr]` (summary beside the list from 768) |
| 9 | `CheckoutPage.tsx:115` | `md:grid-cols-[1.4fr_0.9fr]` |
| 10 | `AuthLayout.tsx:18` | `md:grid-cols-[1fr_1.05fr] md:items-start lg:items-center` |
| 11 | `admin.tsx:59` table | `min-w-[720px]` stays; it now scrolls inside its own `-mx-4` bleed instead of the page |
| 12 | `SiteFooter.tsx:21` | `sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr]` — at 768 four columns of 176px break the address |
| 13 | sticky offsets | `lg:top-28` assumes an `h-16` header + announcement bar; after #4 in §9.1 it is `5.5rem` → use `lg:top-[5.5rem]` |

## 10. Verification

Extend `scripts/ui-check.mjs:141` to `[{360,780},{390,844},{430,932},{768,1024},{834,1112},{1024,768},{1280,900}]`
and add these assertions per viewport:

1. `document.documentElement.scrollWidth - clientWidth === 0` (already at `:135`, now for 7 widths).
2. For every `input, select, textarea` at width < 768: `parseFloat(getComputedStyle(el).fontSize) >= 16`.
3. Touch targets at width < 768: every `button, a, input[type=checkbox], input[type=radio]` with a hit box smaller than 44×44 is reported.
4. Login/register: `#confirmPassword` exists; typing `a` → score 1; `Abcdefg1` → 3; `Abcdefg1!` → 4; `Abcdefg1!x` == `Abcdefg1!`? (confirm mismatch path shows `Passwords do not match.`).
5. Register with `+1 415 555 0132` and `deliveryCountry=US` succeeds; with `+44 7700 900123` and `GB` succeeds.
6. Checkout with `US`: only `Bank Transfer` is offered.
7. No page renders `font-family` containing `serif` on `button, label, input, .text-muted`.

## 11. Not doing (deliberate)

- **No dark mode.** The paper/ink palette is the brand; adding a dark scheme would double every token and rework ~40 screens for a demo store nobody asked to theme. If the lead wants it, it becomes its own slice with `--color-*` mirroring under `[data-theme="dark"]` and a header toggle — not a rider on this one.
- **No `libphonenumber-js`.** 61-row table + E.164 length check is enough for a storefront and keeps the dependency list at zero new packages.
- **No structured address fields** (street / city / postal / state). The user asked for international *shipping*, not address validation; the free-text address stays, with a country select beside it.
