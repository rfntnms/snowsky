import { useMemo } from "react";
import {
  biquadForBand,
  frequencyResponse,
  magnitudeDb,
} from "../lib/response";
import { formatGain, type EqBand } from "../lib/tinyA";

interface EqChartProps {
  bands: EqBand[];
  globalGain: number;
  activeBand: number | null;
}

const WIDTH = 840;
const HEIGHT = 268;
const MARGIN = { top: 16, right: 18, bottom: 36, left: 48 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;
const MIN_FREQUENCY = 20;
const MAX_FREQUENCY = 20000;
const FREQUENCY_TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

function tickLabel(frequency: number): string {
  if (frequency >= 1000) return `${frequency / 1000}k`;
  return String(frequency);
}

export function EqChart({ bands, globalGain, activeBand }: EqChartProps) {
  const points = useMemo(
    () => frequencyResponse(bands, globalGain, 48000, 260),
    [bands, globalGain],
  );
  const maxAbs = useMemo(
    () => points.reduce((largest, point) => Math.max(largest, Math.abs(point.db)), 0),
    [points],
  );
  const range = Math.max(18, Math.ceil((maxAbs + 3) / 6) * 6);

  const xForFrequency = (frequency: number) => {
    const ratio =
      (Math.log10(frequency) - Math.log10(MIN_FREQUENCY)) /
      (Math.log10(MAX_FREQUENCY) - Math.log10(MIN_FREQUENCY));
    return MARGIN.left + ratio * PLOT_WIDTH;
  };
  const yForDb = (db: number) =>
    MARGIN.top + ((range - Math.max(-range, Math.min(range, db))) / (2 * range)) * PLOT_HEIGHT;
  const zeroY = yForDb(0);

  const curvePath = points
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"} ${xForFrequency(point.frequency).toFixed(2)} ${yForDb(point.db).toFixed(2)}`,
    )
    .join(" ");
  const areaPath = `${curvePath} L ${(MARGIN.left + PLOT_WIDTH).toFixed(2)} ${zeroY.toFixed(2)} L ${MARGIN.left.toFixed(2)} ${zeroY.toFixed(2)} Z`;
  const yTicks = [range, range / 2, 0, -range / 2, -range];
  const coefficients = bands.map((band) => biquadForBand(band));

  return (
    <figure className="eq-chart-wrap">
      <div className="eq-chart-topline">
        <span className="chart-title">Predicted response</span>
        <span className="chart-note">
          48 kHz · global {formatGain(globalGain)}
        </span>
      </div>
      <div
        className="chart-scroll"
        role="region"
        aria-label="Frequency response plot. Scroll sideways if the full range is not visible."
        tabIndex={0}
      >
        <svg
          className="eq-chart"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Predicted parametric EQ frequency response"
        >
          <title>Predicted frequency response</title>

          {yTicks.map((tick) => {
            const y = yForDb(tick);
            return (
              <g key={tick}>
                <line
                  className={tick === 0 ? "chart-grid chart-zero" : "chart-grid"}
                  x1={MARGIN.left}
                  x2={MARGIN.left + PLOT_WIDTH}
                  y1={y}
                  y2={y}
                />
                <text className="chart-label chart-label-y" x={MARGIN.left - 9} y={y + 4}>
                  {tick > 0 ? "+" : ""}
                  {tick} dB
                </text>
              </g>
            );
          })}

          {FREQUENCY_TICKS.map((tick) => {
            const x = xForFrequency(tick);
            return (
              <g key={tick}>
                <line
                  className="chart-grid chart-grid-v"
                  x1={x}
                  x2={x}
                  y1={MARGIN.top}
                  y2={MARGIN.top + PLOT_HEIGHT}
                />
                <text
                  className="chart-label chart-label-x"
                  x={x}
                  y={HEIGHT - 12}
                  textAnchor="middle"
                >
                  {tickLabel(tick)}
                </text>
              </g>
            );
          })}

          <path className="chart-area" d={areaPath} />
          <path className="chart-curve" d={curvePath} />

          {bands.map((band, index) => {
            let db = globalGain;
            for (const coefficient of coefficients) {
              db += magnitudeDb(coefficient, band.frequency);
            }
            const x = xForFrequency(band.frequency);
            const y = yForDb(db);
            const isActive = activeBand === index;
            return (
              <g key={band.position}>
                {isActive ? <circle className="chart-marker-halo" cx={x} cy={y} r={9} /> : null}
                <circle
                  className={`chart-marker ${isActive ? "is-active" : ""}`}
                  cx={x}
                  cy={y}
                  r={isActive ? 4.5 : 3}
                />
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="chart-footnote">
        Log frequency scale. Adjust a band's gain to update the curve.
        <span className="chart-scroll-hint"> Scroll the plot sideways to see the full range.</span>
      </figcaption>
    </figure>
  );
}
