import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import type { AccountOrderSummary } from "../../../shared/dto";
import { formatCentavos } from "../../../shared/money";
import { Alert, Button, Field, PageLoader, SectionHeading, StatusBadge, inputClass, textareaClass } from "../../components/ui";
import { api, ApiError, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { formatDate } from "../../lib/format";

export function AccountPage() {
  const { user, loading, setUser, signOut } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({ name: "", contactNumber: "", deliveryAddress: "" });
  const [profileState, setProfileState] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [passwordState, setPasswordState] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [orders, setOrders] = useState<AccountOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setProfile({
      name: user.name,
      contactNumber: user.contactNumber ?? "",
      deliveryAddress: user.deliveryAddress ?? "",
    });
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
    try {
      const body = await api<{ user: typeof user }>("/api/auth/profile", {
        method: "PATCH",
        body: {
          name: profile.name,
          contactNumber: profile.contactNumber,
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
    try {
      await api("/api/auth/password", { method: "POST", body: passwords });
      setPasswords({ currentPassword: "", newPassword: "" });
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
    <div className="mx-auto max-w-[1100px] px-4 py-12 sm:px-6 lg:py-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-full bg-ink font-display text-lg text-paper">{initials}</span>
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Your account</p>
            <h1 className="font-display text-3xl">{user.name}</h1>
            <p className="text-sm text-muted">
              {user.email} · member since {formatDate(user.createdAt)}
            </p>
          </div>
        </div>
        <Button variant="secondary" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.15fr_1fr]">
        <section className="space-y-5 rounded-3xl border border-line bg-surface p-6 sm:p-8">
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
            <Field label="Mobile number" htmlFor="acc-contact">
              <input
                id="acc-contact"
                className={inputClass}
                value={profile.contactNumber}
                onChange={(event) => setProfile({ ...profile, contactNumber: event.target.value })}
                placeholder="+63 917 000 0000"
              />
            </Field>
            <Field label="Delivery address" htmlFor="acc-address">
              <textarea
                id="acc-address"
                className={textareaClass}
                value={profile.deliveryAddress}
                onChange={(event) => setProfile({ ...profile, deliveryAddress: event.target.value })}
                placeholder="Unit, street, barangay, city, postal code"
              />
            </Field>
            <Button type="submit" loading={savingProfile}>
              Save changes
            </Button>
          </form>
        </section>

        <section className="space-y-5 rounded-3xl border border-line bg-surface p-6 sm:p-8">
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
            <Field label="New password" htmlFor="acc-new" hint="At least 8 characters, with a letter and a number." required>
              <input
                id="acc-new"
                type="password"
                autoComplete="new-password"
                className={inputClass}
                value={passwords.newPassword}
                onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
                required
              />
            </Field>
            <Button type="submit" variant="secondary" loading={savingPassword}>
              Update password
            </Button>
          </form>
        </section>
      </div>

      <section className="mt-8 space-y-5 rounded-3xl border border-line bg-surface p-6 sm:p-8">
        <SectionHeading
          title="Order history"
          description="Orders placed while signed in appear here with their current status."
          action={
            <Link to="/track-order" className="text-xs uppercase tracking-[0.16em] text-muted underline underline-offset-4 hover:text-ink">
              Track a guest order
            </Link>
          }
        />
        {ordersLoading ? (
          <p className="text-sm text-muted">Loading orders…</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-muted">
            No orders yet.{" "}
            <Link to="/products" className="text-ink underline underline-offset-4">
              Browse the collection
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <Link to={"/order/" + order.orderNumber} className="font-medium underline underline-offset-4">
                    {order.orderNumber}
                  </Link>
                  <p className="text-xs text-muted">
                    {formatDate(order.createdAt)} · {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
                  </p>
                </div>
                <div className="flex items-center gap-4">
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
