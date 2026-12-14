import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

/** Outline icons drawn on the same 24px grid and stroke weight as the rest of the UI. */
export function UserIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.75 20a7.25 7.25 0 0 1 14.5 0" />
    </svg>
  );
}

export function CartIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M3 4h2.1l2.05 10.1a1.5 1.5 0 0 0 1.47 1.2h8.55a1.5 1.5 0 0 0 1.45-1.12L20.6 7.2H6" />
      <circle cx="9.6" cy="19.2" r="1.25" />
      <circle cx="17.4" cy="19.2" r="1.25" />
    </svg>
  );
}

/**
 * The familiar Google Maps pin: red teardrop, white ring and blue centre.
 * The mark is decorative; the adjacent link text carries the meaning.
 */
export function GoogleMapsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path
        fill="#ea4335"
        d="M12 2.25A6.75 6.75 0 0 0 5.25 9c0 4.95 6.75 12.75 6.75 12.75S18.75 13.95 18.75 9A6.75 6.75 0 0 0 12 2.25Z"
      />
      <circle cx="12" cy="9" r="2.7" fill="#fff" />
      <circle cx="12" cy="9" r="1.45" fill="#4285f4" />
    </svg>
  );
}
