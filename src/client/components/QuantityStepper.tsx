import { cx } from "./ui";

interface QuantityStepperProps {
  value: number;
  max: number;
  min?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
  label?: string;
}

export function QuantityStepper({
  value,
  max,
  min = 1,
  disabled = false,
  onChange,
  label = "Quantity",
}: QuantityStepperProps) {
  const cap = Math.max(min, max);
  return (
    <div className="inline-flex items-center rounded-control border border-line-strong bg-surface">
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center text-lg leading-none text-ink-soft transition-colors hover:bg-paper-deep disabled:cursor-not-allowed disabled:opacity-40 sm:size-9"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label={"Decrease " + label.toLowerCase()}
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={cap}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => {
          const next = Number.parseInt(event.target.value, 10);
          onChange(Number.isFinite(next) ? Math.min(Math.max(next, min), cap) : min);
        }}
        className={cx(
          "h-11 w-12 border-x border-line-strong bg-transparent text-center text-base tabular-nums outline-none sm:h-9 sm:w-11 sm:text-sm",
          "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        )}
      />
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center text-lg leading-none text-ink-soft transition-colors hover:bg-paper-deep disabled:cursor-not-allowed disabled:opacity-40 sm:size-9"
        onClick={() => onChange(Math.min(cap, value + 1))}
        disabled={disabled || value >= cap}
        aria-label={"Increase " + label.toLowerCase()}
      >
        +
      </button>
    </div>
  );
}
