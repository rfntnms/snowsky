import type { CSSProperties } from "react";
import {
  FILTER_OPTIONS,
  FREQUENCY_MAX,
  FREQUENCY_MIN,
  GAIN_MAX,
  GAIN_MIN,
  Q_MAX,
  Q_MIN,
  filterShortLabel,
  type EqBand,
  type FilterType,
} from "../lib/tinyA";
import { NumberField } from "./NumberField";

interface BandTableProps {
  bands: EqBand[];
  activeBand: number | null;
  disabled: boolean;
  onSelectBand: (index: number) => void;
  onBandChange: (index: number, patch: Partial<EqBand>) => void;
}

export function BandTable({
  bands,
  activeBand,
  disabled,
  onSelectBand,
  onBandChange,
}: BandTableProps) {
  return (
    <div className={`band-table ${disabled ? "is-readonly" : ""}`}>
      <div className="band-header" aria-hidden="true">
        <span>Band</span>
        <span>Filter</span>
        <span>Frequency</span>
        <span>Gain</span>
        <span>Q</span>
      </div>
      {bands.map((band, index) => {
        const gainPercent = ((band.gain - GAIN_MIN) / (GAIN_MAX - GAIN_MIN)) * 100;
        const rangeStyle = { "--gain-pct": `${gainPercent}%` } as CSSProperties;
        return (
          <div
            key={band.position}
            className={`band-row ${activeBand === index ? "is-active" : ""}`}
            onFocusCapture={() => onSelectBand(index)}
          >
            <div className="band-cell band-identity">
              <button
                type="button"
                className="band-pick"
                aria-pressed={activeBand === index}
                aria-label={`Select band ${index + 1} for the chart`}
                onClick={() => onSelectBand(index)}
              >
                <span className="band-number">{String(index + 1).padStart(2, "0")}</span>
                <span className="band-short">{filterShortLabel(band.filterType)}</span>
              </button>
            </div>
            <div className="band-cell" data-label="Filter">
              <select
                className="select compact"
                aria-label={`Band ${index + 1} filter type`}
                value={band.filterType}
                disabled={disabled}
                onChange={(event) =>
                  onBandChange(index, { filterType: Number(event.target.value) as FilterType })
                }
              >
                {FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="band-cell" data-label="Frequency">
              <NumberField
                value={band.frequency}
                min={FREQUENCY_MIN}
                max={FREQUENCY_MAX}
                step={1}
                decimals={0}
                suffix="Hz"
                ariaLabel={`Band ${index + 1} frequency`}
                disabled={disabled}
                onChange={(value) => onBandChange(index, { frequency: value })}
              />
            </div>
            <div className="band-cell band-gain" data-label="Gain">
              <input
                className="range"
                style={rangeStyle}
                type="range"
                min={GAIN_MIN}
                max={GAIN_MAX}
                step={0.1}
                value={band.gain}
                aria-label={`Band ${index + 1} gain`}
                disabled={disabled}
                onChange={(event) =>
                  onBandChange(index, { gain: Number(event.target.value) })
                }
              />
              <NumberField
                value={band.gain}
                min={GAIN_MIN}
                max={GAIN_MAX}
                step={0.1}
                decimals={1}
                suffix="dB"
                ariaLabel={`Band ${index + 1} gain value`}
                disabled={disabled}
                onChange={(value) => onBandChange(index, { gain: value })}
              />
            </div>
            <div className="band-cell" data-label="Q">
              <NumberField
                value={band.qValue}
                min={Q_MIN}
                max={Q_MAX}
                step={0.01}
                decimals={2}
                ariaLabel={`Band ${index + 1} Q`}
                disabled={disabled}
                onChange={(value) => onBandChange(index, { qValue: value })}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
