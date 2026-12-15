import { useEffect, useState, type FormEvent } from "react";
import type { AccountUser } from "../../../../shared/dto";
import { COUNTRIES, byCode, countryName } from "../../../../shared/countries";
import { phoneError, splitE164, toE164 } from "../../../../shared/phone";
import { MapsLink } from "../../../components/MapsLink";
import { PhoneField } from "../../../components/PhoneField";
import { Alert, Button, Field, SectionHeading, inputClass, selectClass, textareaClass } from "../../../components/ui";
import { api } from "../../../lib/api";
import { formErrorMessage, type FormFeedback } from "./form-feedback";

interface ProfileSectionProps {
  user: AccountUser;
  onUserUpdated: (user: AccountUser) => void;
}

export function ProfileSection({ user, onUserUpdated }: ProfileSectionProps) {
  const [profile, setProfile] = useState({
    name: user.name,
    deliveryCountry: user.deliveryCountry ?? "PH",
    deliveryAddress: user.deliveryAddress ?? "",
  });
  const [national, setNational] = useState(() => splitE164(user.contactNumber).national);
  const [phoneCountry, setPhoneCountry] = useState(() => splitE164(user.contactNumber).country.code);
  const [profileState, setProfileState] = useState<FormFeedback | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    const parsed = splitE164(user.contactNumber);
    setProfile({
      name: user.name,
      deliveryCountry: user.deliveryCountry ?? "PH",
      deliveryAddress: user.deliveryAddress ?? "",
    });
    setNational(parsed.national);
    setPhoneCountry(parsed.country.code);
  }, [user]);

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
      const body = await api<{ user: AccountUser }>("/api/auth/profile", {
        method: "PATCH",
        body: {
          name: profile.name,
          contactNumber: national.trim() ? toE164(byCode(phoneCountry).dial, national) : "",
          deliveryCountry: profile.deliveryCountry,
          deliveryAddress: profile.deliveryAddress,
        },
      });
      onUserUpdated(body.user);
      setProfileState({ tone: "success", message: "Profile saved." });
    } catch (error) {
      setProfileState({ tone: "error", message: formErrorMessage(error, "Could not save your profile.") });
    } finally {
      setSavingProfile(false);
    }
  }

  return (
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
  );
}
