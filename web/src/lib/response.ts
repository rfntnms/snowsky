import type { EqBand } from "./tinyA";

export interface BiquadCoefficients {
  b0: number;
  b1: number;
  b2: number;
  a0: number;
  a1: number;
  a2: number;
}

export interface ResponsePoint {
  frequency: number;
  db: number;
}

const SAMPLE_RATE = 48000;

/**
 * Same coefficient layout used by the official FiiO Control web client for
 * TINY A (48 kHz visualization). The device uses its own fixed-point DSP.
 */
export function biquadForBand(
  band: EqBand,
  sampleRate = SAMPLE_RATE,
): BiquadCoefficients {
  const frequency = Math.max(1, Math.min(band.frequency, sampleRate / 2 - 1));
  const q = Number.isFinite(band.qValue) && band.qValue > 0 ? band.qValue : 1;
  const w0 = (2 * Math.PI * frequency) / sampleRate;
  const amplitude = Math.pow(10, band.gain / 40);
  const sqrtA = Math.sqrt(amplitude);
  const sinW = Math.sin(w0);
  const cosW = Math.cos(w0);
  const alpha = sinW / (2 * q);

  switch (band.filterType) {
    case 0: // PEAK
      return {
        b0: 1 + alpha * amplitude,
        b1: -2 * cosW,
        b2: 1 - alpha * amplitude,
        a0: 1 + alpha / amplitude,
        a1: -2 * cosW,
        a2: 1 - alpha / amplitude,
      };
    case 1: // LOW_SHELF
      return {
        b0: amplitude * (amplitude + 1 - (amplitude - 1) * cosW + 2 * sqrtA * alpha),
        b1: 2 * amplitude * (amplitude - 1 - (amplitude + 1) * cosW),
        b2: amplitude * (amplitude + 1 - (amplitude - 1) * cosW - 2 * sqrtA * alpha),
        a0: amplitude + 1 + (amplitude - 1) * cosW + 2 * sqrtA * alpha,
        a1: -2 * (amplitude - 1 + (amplitude + 1) * cosW),
        a2: amplitude + 1 + (amplitude - 1) * cosW - 2 * sqrtA * alpha,
      };
    case 2: // HIGH_SHELF
      return {
        b0: amplitude * (amplitude + 1 + (amplitude - 1) * cosW + 2 * sqrtA * alpha),
        b1: -2 * amplitude * (amplitude - 1 + (amplitude + 1) * cosW),
        b2: amplitude * (amplitude + 1 + (amplitude - 1) * cosW - 2 * sqrtA * alpha),
        a0: amplitude + 1 - (amplitude - 1) * cosW + 2 * sqrtA * alpha,
        a1: 2 * (amplitude - 1 - (amplitude + 1) * cosW),
        a2: amplitude + 1 - (amplitude - 1) * cosW - 2 * sqrtA * alpha,
      };
    case 3: // BAND_PASS
      return {
        b0: alpha,
        b1: 0,
        b2: -alpha,
        a0: 1 + alpha,
        a1: -2 * cosW,
        a2: 1 - alpha,
      };
    case 4: // LOW_PASS
      return {
        b0: (1 - cosW) / 2,
        b1: 1 - cosW,
        b2: (1 - cosW) / 2,
        a0: 1 + alpha,
        a1: -2 * cosW,
        a2: 1 - alpha,
      };
    case 5: // HIGH_PASS
      return {
        b0: (1 + cosW) / 2,
        b1: -(1 + cosW),
        b2: (1 + cosW) / 2,
        a0: 1 + alpha,
        a1: -2 * cosW,
        a2: 1 - alpha,
      };
    case 6: // ALL_PASS
      return {
        b0: 1 - alpha,
        b1: -2 * cosW,
        b2: 1 + alpha,
        a0: 1 + alpha,
        a1: -2 * cosW,
        a2: 1 - alpha,
      };
    default:
      return { b0: 1, b1: 0, b2: 0, a0: 1, a1: 0, a2: 0 };
  }
}

export function magnitudeDb(
  coefficients: BiquadCoefficients,
  frequency: number,
  sampleRate = SAMPLE_RATE,
): number {
  const w = (2 * Math.PI * frequency) / sampleRate;
  const cosW = Math.cos(w);
  const sinW = Math.sin(w);
  const cos2W = Math.cos(2 * w);
  const sin2W = Math.sin(2 * w);
  const { b0, b1, b2, a0, a1, a2 } = coefficients;
  const numeratorRe = b0 + b1 * cosW + b2 * cos2W;
  const numeratorIm = -(b1 * sinW + b2 * sin2W);
  const denominatorRe = a0 + a1 * cosW + a2 * cos2W;
  const denominatorIm = -(a1 * sinW + a2 * sin2W);
  const numerator = Math.hypot(numeratorRe, numeratorIm);
  const denominator = Math.hypot(denominatorRe, denominatorIm);
  const magnitude = denominator === 0 ? 0 : numerator / denominator;
  return 20 * Math.log10(Math.max(magnitude, 1e-12));
}

export function frequencyResponse(
  bands: EqBand[],
  globalGain: number,
  sampleRate = SAMPLE_RATE,
  pointCount = 240,
): ResponsePoint[] {
  const coefficients = bands.map((band) => biquadForBand(band, sampleRate));
  const minLog = Math.log10(20);
  const maxLog = Math.log10(20000);
  const points: ResponsePoint[] = [];

  for (let index = 0; index < pointCount; index += 1) {
    const t = index / (pointCount - 1);
    const frequency =
      index === pointCount - 1 ? 20000 : Math.pow(10, minLog + (maxLog - minLog) * t);
    let db = globalGain;
    for (const biquad of coefficients) {
      db += magnitudeDb(biquad, frequency, sampleRate);
    }
    points.push({ frequency, db });
  }
  return points;
}
