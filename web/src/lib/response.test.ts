import { describe, expect, it } from "vitest";
import { biquadForBand, frequencyResponse, magnitudeDb } from "./response";
import type { EqBand } from "./tinyA";

function band(patch: Partial<EqBand>): EqBand {
  return {
    position: 0,
    gain: 0,
    frequency: 1000,
    qValue: 1,
    filterType: 0,
    ...patch,
  };
}

describe("PEQ response visualization", () => {
  it("places a +6 dB peak at its center frequency", () => {
    const coefficients = biquadForBand(band({ gain: 6, qValue: 2 }));
    expect(magnitudeDb(coefficients, 1000)).toBeCloseTo(6, 1);
  });

  it("approaches the shelf gain on the expected side", () => {
    const low = biquadForBand(band({ gain: 6, frequency: 500, filterType: 1 }));
    const high = biquadForBand(band({ gain: 6, frequency: 500, filterType: 2 }));
    expect(magnitudeDb(low, 20)).toBeCloseTo(6, 0);
    expect(magnitudeDb(low, 15000)).toBeCloseTo(0, 0);
    expect(magnitudeDb(high, 20)).toBeCloseTo(0, 0);
    expect(magnitudeDb(high, 15000)).toBeCloseTo(6, 0);
  });

  it("keeps all-pass magnitude at unity", () => {
    const coefficients = biquadForBand(band({ gain: 9, frequency: 1000, qValue: 2, filterType: 6 }));
    expect(magnitudeDb(coefficients, 20)).toBeCloseTo(0, 5);
    expect(magnitudeDb(coefficients, 1000)).toBeCloseTo(0, 5);
    expect(magnitudeDb(coefficients, 18000)).toBeCloseTo(0, 5);
  });

  it("applies global gain to all response points", () => {
    const points = frequencyResponse([], -2, 48000, 12);
    expect(points).toHaveLength(12);
    for (const point of points) {
      expect(point.db).toBeCloseTo(-2, 5);
      expect(point.frequency).toBeGreaterThanOrEqual(20);
      expect(point.frequency).toBeLessThanOrEqual(20000);
    }
  });
});
