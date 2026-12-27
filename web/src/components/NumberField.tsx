import { useEffect, useState, type KeyboardEvent } from "react";

interface NumberFieldProps {
  value: number;
  min: number;
  max: number;
  step: number;
  decimals?: number;
  suffix?: string;
  ariaLabel: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function NumberField({
  value,
  min,
  max,
  step,
  decimals = 0,
  suffix,
  ariaLabel,
  disabled = false,
  onChange,
}: NumberFieldProps) {
  const format = (next: number) => next.toFixed(decimals);
  const [text, setText] = useState(() => format(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(format(value));
    // format is derived from decimals; value/focused drive the sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, value, decimals]);

  const commit = () => {
    const parsed = Number(text.replace(",", "."));
    if (!Number.isFinite(parsed)) {
      setText(format(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    const snapped = Math.round(clamped / step) * step;
    const bounded = Math.min(max, Math.max(min, snapped));
    const factor = 10 ** decimals;
    const normalized = Math.round(bounded * factor) / factor;
    setText(format(normalized));
    if (Math.abs(normalized - value) > 10 ** -(decimals + 2)) {
      onChange(normalized);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setText(format(value));
      event.currentTarget.blur();
    }
  };

  return (
    <span className={`number-field ${disabled ? "is-disabled" : ""}`}>
      <input
        type="text"
        inputMode="decimal"
        value={text}
        aria-label={ariaLabel}
        disabled={disabled}
        onFocus={() => setFocused(true)}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={onKeyDown}
      />
      {suffix ? <span className="number-suffix">{suffix}</span> : null}
    </span>
  );
}
