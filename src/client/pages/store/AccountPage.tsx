import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import type { AccountOrderSummary } from "../../../shared/dto";
import { COUNTRIES, byCode, countryName } from "../../../shared/countries";
import { passwordMeetsRules } from "../../../shared/password";
import { phoneError, splitE164, toE164 } from "../../../shared/phone";
import { PasswordStrength } from "../../components/PasswordStrength";
import { PhoneField } from "../../components/PhoneField";
import { MapsLink } from "../../components/MapsLink";
import { Alert, Button, Field, PageLoader, SectionHeading, Skeleton, StatusBadge, inputClass, selectClass, textareaClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { formatCentavos, formatDate } from "../../lib/format";

const HELP_LINKS = [
  { label: "Track an order", to: "/track-order" },
  { label: "Shipping and returns", to: "/support/shipping-returns" },
  { label: "Contact support", to: "/support/contact" },
  { label: "Terms & Conditions", to: "/terms" },
];

export function AccountPage() {
  const { user, loading, setUser, signOut } = useAuth();
  const navigate = useNavigate();
  const saved = splitE164(user?.contactNumber);

  const [profile, setProfile] = useState({
    name: "",
    deliveryCountry: "PH",
    deliveryAddress: "",
  });
  const [national, setNational] = useState("");
  const [phoneCountry, setPhoneCountry] = useState(saved.country.code);
  const [profileState, setProfileState] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [passwordState, setPasswordState] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [orders, setOrders] = useState<AccountOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const parsed = splitE164(user.contactNumber);
    setProfile({
      name: user.name,
      deliveryCountry: user.deliveryCountry ?? "PH",
      deliveryAddress: user.deliveryAddress ?? "",
    });
    setNational(parsed.national);
    setPhoneCountry(parsed.country.code);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    api<{ orders: AccountOrderSummary[] }>("/api/account/orders", { signal: controller.signal })
      .then((body) => setOrders(body.orders))
      .catch(() => setOrders([]))
      .finally(() => setOrdersLoading(false));
    return () => controller.abort();
  }, [user]);

  if (loading) return <PageLoader label="Loading your account" />;
  if (!user) return <Navigate to="/login" replace state={{ from: "/account" }} />;

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileState(null);
    const problem = national.trim() ? phoneError(byCode(phoneCountry), national) : null;
    if (problem) {
      setProfileState({ tone: "error", message: problem });
      setSavingProfile(false);
      return;
    }
    try {
      const body = await api<{ user: typeof user }>("/api/auth/profile", {
        method: "PATCH",
        body: {
          name: profile.name,
          contactNumber: national.trim() ? toE164(byCode(phoneCountry).dial, national) : "",
          deliveryCountry: profile.deliveryCountry,
          deliveryAddress: profile.deliveryAddress,
        },
      });
      setUser(body.user);
      setProfileState({ tone: "success", message: "Profile saved." });
    } catch (error) {
      const fields = error instanceof ApiError ? fieldErrors(error) : {};
      setProfileState({
        tone: "error",
        message: Object.values(fields)[0] ?? (error instanceof ApiError ? error.message : "Could not save your profile."),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordState(null);
    if (!passwordMeetsRules(passwords.newPassword)) {
      setPasswordState({ tone: "error", message: "Your new password does not meet every rule yet." });
      setSavingPassword(false);
      return;
    }
    if (passwords.newPassword !== passwords.confirm) {
      setPasswordState({ tone: "error", message: "The new passwords do not match." });
      setSavingPassword(false);
      return;
    }
    try {
      await api("/api/auth/password", {
        method: "POST",
        body: { currentPassword: passwords.currentPassword, newPassword: passwords.newPassword },
      });
      setPasswords({ currentPassword: "", newPassword: "", confirm: "" });
      setPasswordState({ tone: "success", message: "Password updated. Other devices were signed out." });
    } catch (error) {
      const fields = error instanceof ApiError ? fieldErrors(error) : {};
      setPasswordState({
        tone: "error",
        message: Object.values(fields)[0] ?? (error instanceof ApiError ? error.message : "Could not update your password."),
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate("/", { replace: true });
  }

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-col gap-5 border-b border-line pb-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-pill bg-ink text-base font-medium text-paper">
            {initials}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Your account</p>
            <h1 className="break-words font-display text-2xl sm:text-3xl">{user.name}</h1>
            <p className="mt-1 break-words text-sm text-muted">{user.email}</p>
            <p className="text-xs text-muted">Member since {formatDate(user.createdAt)}</p>
          </div>
        </div>
        <Button variant="secondary" onClick={handleSignOut} className="w-full sm:w-auto">
          Sign out
        </Button>
      </header>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-8">
        <section className="space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-8">
          <SectionHeading title="Delivery details" description="Saved here and pre-filled at checkout." />
          {profileState ? <Alert tone={profileState.tone}>{profileState.message}</Alert> : null}
          <form className="space-y-4" onSubmit={saveProfile}>
            <Field label="Full name" htmlFor="acc-name" required>
              <input
                id="acc-name"
                className={inputClass}
                value={profile.name}
                onChange={(event) => setProfile({ ...profile, name: event.target.value })}
                required
              />
            </Field>
            <Field label="Phone number" htmlFor="acc-contact">
              <PhoneField
                countryCode={phoneCountry}
                onCountryCodeChange={setPhoneCountry}
                national={national}
                onNationalChange={setNational}
                id="acc-contact"
              />
            </Field>
            <Field label="Country" htmlFor="acc-country">
              <select
                id="acc-country"
                autoComplete="country"
                className={selectClass}
                value={profile.deliveryCountry}
                onChange={(event) => setProfile({ ...profile, deliveryCountry: event.target.value })}
              >
                {COUNTRIES.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Delivery address"
              htmlFor="acc-address"
              hint="Street address, city, state or province, postal code."
            >
              <textarea
                id="acc-address"
                className={textareaClass}
                value={profile.deliveryAddress}
                onChange={(event) => setProfile({ ...profile, deliveryAddress: event.target.value })}
                placeholder="Street address, city, state or province, postal code"
              />
            </Field>
            {profile.deliveryAddress.trim() ? (
              <div className="flex flex-col gap-3 rounded-surface border border-line bg-paper px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-muted">
                  Check the address opens where you expect before you save.
                </p>
                <MapsLink
                  address={profile.deliveryAddress}
                  country={countryName(profile.deliveryCountry)}
                  label="Find on Google Maps"
                  className="self-start sm:self-auto"
                />
              </div>
            ) : null}
            <div className="border-t border-line pt-5">
              <Button type="submit" loading={savingProfile} className="w-full sm:w-auto">
                Save changes
              </Button>
            </div>
          </form>
        </section>

        <div className="space-y-6">
          <section className="space-y-5 rounded-panel border border-line bg-surface p-5 sm:p-8">
          <SectionHeading title="Password" description="Changing it signs out every other device." />
          {passwordState ? <Alert tone={passwordState.tone}>{passwordState.message}</Alert> : null}
          <form className="space-y-4" onSubmit={savePassword}>
            <Field label="Current password" htmlFor="acc-current" required>
              <input
                id="acc-current"
                type="password"
                autoComplete="current-password"
                className={inputClass}
                value={passwords.currentPassword}
                onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
                required
              />
            </Field>
            <div className="space-y-2">
              <Field label="New password" htmlFor="acc-new" required>
                <input
                  id="acc-new"
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  aria-describedby="password-rules"
                  className={inputClass}
                  value={passwords.newPassword}
                  onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
                  required
                />
              </Field>
              <PasswordStrength value={passwords.newPassword} />
            </div>
            <Field
              label="Confirm new password"
              htmlFor="acc-confirm"
              required
              error={
                passwords.confirm && passwords.confirm !== passwords.newPassword && passwords.confirm.length >= passwords.newPassword.length
                  ? "Passwords do not match."
                  : undefined
              }
            >
              <input
                id="acc-confirm"
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                className={inputClass}
                value={passwords.confirm}
                onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
                required
              />
            </Field>
            <div className="border-t border-line pt-5">
              <Button type="submit" variant="secondary" loading={savingPassword} className="w-full sm:w-auto">
                Update password
              </Button>
            </div>
          </form>
          </section>

          <section className="rounded-panel border border-line bg-surface p-5 sm:p-6">
            <h2 className="text-lg">Need a hand?</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">Delivery questions, returns and store policies.</p>
            <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
              {HELP_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-ink-soft transition-colors hover:text-ink"
                  >
                    {link.label}
                    <span aria-hidden="true" className="text-muted">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <section className="mt-6 rounded-panel border border-line bg-surface p-5 sm:mt-8 sm:p-8">
        <SectionHeading
          title="Order history"
          description="Orders placed while signed in appear here with their current status."
          action={
            <Link
              to="/track-order"
              className="inline-flex min-h-11 items-center text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink sm:min-h-0"
            >
              Track a guest order
            </Link>
          }
        />
        {ordersLoading ? (
          <div className="mt-5 space-y-3" role="status" aria-label="Loading orders">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-surface border border-dashed border-line-strong bg-paper px-5 py-8 text-center">
            <div className="space-y-1">
              <p className="text-sm font-medium text-ink">No orders yet</p>
              <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted">
                Orders you place while signed in appear here with their current status.
              </p>
            </div>
            <Link
              to="/products"
              className="inline-flex min-h-11 items-center justify-center rounded-control border border-line-strong bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/40 hover:bg-paper-deep sm:min-h-10"
            >
              Browse the collection
            </Link>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <Link
                    to={"/order/" + order.orderNumber}
                    className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 sm:min-h-0"
                  >
                    {order.orderNumber}
                  </Link>
                  <p className="text-xs text-muted">
                    {formatDate(order.createdAt)} · {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <StatusBadge status={order.status} />
                  <span className="text-sm tabular-nums">{formatCentavos(order.totalCentavos)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
