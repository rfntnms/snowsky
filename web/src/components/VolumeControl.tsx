import { useEffect, useState, type CSSProperties } from "react";
import { VOLUME_MAX, VOLUME_MIN } from "../lib/tinyA";

interface VolumeControlProps {
  value: number | null;
  busy: boolean;
  onApply: (value: number) => void;
}

export function VolumeControl({ value, busy, onApply }: VolumeControlProps) {
  const [draft, setDraft] = useState(value ?? 0);
  useEffect(() => {
    if (value !== null) setDraft(value);
  }, [value]);

  const unavailable = value === null;
  const canApply = !unavailable && draft !== value && !busy;
  const fill = `${((draft - VOLUME_MIN) / (VOLUME_MAX - VOLUME_MIN)) * 100}%`;

  return (
    <section className="output-block" aria-labelledby="volume-title">
      <div className="output-heading">
        <h2 className="output-title" id="volume-title">
          Volume
        </h2>
        <span className="output-state">{unavailable ? "Not read" : "0 to 60"}</span>
      </div>
      <p className="output-copy">
        {unavailable
          ? "This firmware did not answer the volume query."
          : "Hardware volume. The value is read back after each change."}
      </p>
      <div className="volume-readout">
        <output className="volume-number" htmlFor="volume-range">
          {unavailable ? "Not read" : draft}
        </output>
        {unavailable ? null : <span className="volume-scale">/ {VOLUME_MAX}</span>}
      </div>
      <input
        id="volume-range"
        className="range range-large"
        style={{ "--gain-pct": fill } as CSSProperties}
        type="range"
        min={VOLUME_MIN}
        max={VOLUME_MAX}
        step={1}
        value={unavailable ? 0 : draft}
        aria-labelledby="volume-title"
        disabled={unavailable || busy}
        onChange={(event) => setDraft(Number(event.target.value))}
      />
      <div className="range-labels">
        <span>Quiet</span>
        <span>Max</span>
      </div>
      <div className="output-actions">
        <button
          type="button"
          className="button primary"
          disabled={!canApply}
          onClick={() => onApply(draft)}
        >
          Set volume
        </button>
        {draft !== value && !unavailable ? (
          <button
            type="button"
            className="button ghost"
            disabled={busy}
            onClick={() => setDraft(value)}
          >
            Revert
          </button>
        ) : null}
      </div>
    </section>
  );
}
