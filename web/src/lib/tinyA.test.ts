import { describe, expect, it } from "vitest";
import {
  GAIN_MAX,
  GAIN_MIN,
  PRESET_FILE_VERSION,
  Q_MAX,
  Q_MIN,
  bandsEquivalent,
  buildPresetOptions,
  decodeBand,
  decodeFirmwareLabel,
  decodeGain,
  decodePresetName,
  encodeBand,
  encodeGain,
  encodePresetName,
  firmwareLabel,
  isTinyAProductId,
  parsePresetFile,
  parseSquiglinkText,
  presetKind,
  presetLabel,
  sanitizePresetNameBytes,
  sanitizePresetNameInput,
  type EqBand,
} from "./tinyA";

describe("gain codec", () => {
  it("decodes and encodes signed gain in tenths of a dB", () => {
    expect(decodeGain(Uint8Array.of(0xff, 0xec))).toBe(-2);
    expect(Array.from(encodeGain(-2))).toEqual([0xff, 0xec]);
    expect(Array.from(encodeGain(3))).toEqual([0x00, 0x1e]);
  });

  it("rejects out-of-range gain", () => {
    expect(() => encodeGain(GAIN_MIN - 0.1)).toThrow();
    expect(() => encodeGain(GAIN_MAX + 0.1)).toThrow();
  });
});

describe("PEQ band codec", () => {
  it("decodes the original band 0 payload observed on hardware", () => {
    const band = decodeBand(Uint8Array.of(0x00, 0xff, 0xdc, 0x00, 0x14, 0x00, 0x64, 0x00));
    expect(band).toEqual({
      position: 0,
      gain: -3.6,
      frequency: 20,
      qValue: 1,
      filterType: 0,
    });
  });

  it("round-trips a peak filter", () => {
    const band: EqBand = {
      position: 2,
      gain: 3,
      frequency: 1000,
      qValue: 0.7,
      filterType: 0,
    };
    expect(Array.from(encodeBand(band))).toEqual([
      0x02, 0x00, 0x1e, 0x03, 0xe8, 0x00, 0x46, 0x00,
    ]);
    expect(decodeBand(encodeBand(band))).toEqual(band);
  });

  it("validates range and filter type", () => {
    expect(() => encodeBand({ position: 0, gain: 0, frequency: 20, qValue: Q_MIN - 0.01, filterType: 0 })).toThrow();
    expect(() => encodeBand({ position: 0, gain: 0, frequency: 20, qValue: Q_MAX + 0.01, filterType: 0 })).toThrow();
    expect(() => encodeBand({ position: 0, gain: 0, frequency: 20, qValue: 1, filterType: 7 as 0 })).toThrow();
  });

  it("compares bands with codec precision", () => {
    const base: EqBand = { position: 0, gain: 0.4, frequency: 1000, qValue: 0.7, filterType: 0 };
    expect(bandsEquivalent(base, { ...base, gain: 0.41, qValue: 0.701 })).toBe(true);
    expect(bandsEquivalent({ ...base, qValue: 6.82 }, { ...base, qValue: 6.84 })).toBe(true);
    expect(bandsEquivalent(base, { ...base, filterType: 1 })).toBe(false);
  });
});

describe("firmware labels", () => {
  it("decodes the live 1.3.0 triple", () => {
    expect(decodeFirmwareLabel(Uint8Array.of(1, 3, 0))).toBe("1.3.0");
    expect(decodeFirmwareLabel(Uint8Array.of(0x31, 0x2e, 0x33))).toBe("1.3");
  });

  it("falls back to dotted hex for binary payloads", () => {
    expect(firmwareLabel([1, 3, 0, 9])).toBe("01.03.00.09");
  });
});

describe("USB product IDs", () => {
  it("accepts UAC2 and UAC1 identities", () => {
    expect(isTinyAProductId(0x0147)).toBe(true);
    expect(isTinyAProductId(0x0146)).toBe(true);
    expect(isTinyAProductId(0x0148)).toBe(false);
  });
});

describe("preset metadata", () => {
  it("classifies current-firmware preset IDs", () => {
    expect(presetKind(0)).toBe("factory");
    expect(presetKind(160)).toBe("user");
    expect(presetKind(162)).toBe("user");
    expect(presetKind(240)).toBe("close");
    expect(presetKind(10)).toBe("unknown");
  });

  it("builds readable labels from stored user names", () => {
    const names = { 160: "TINC2,", 161: "FUN|", 162: "FH3" };
    expect(presetLabel(160, names)).toBe("User 1 · TINC2,");
    expect(presetLabel(162, names)).toBe("User 3 · FH3");
    expect(presetLabel(10, names)).toBe("Preset 10 (unrecognized)");
    expect(buildPresetOptions(names).some((option) => option.id === 162 && option.kind === "user")).toBe(true);
  });

  it("sanitizes invalid and control bytes in stored names", () => {
    const first = Uint8Array.of(0x54, 0x49, 0x4e, 0x43, 0x32, 0x2c, 0x02, 0x00);
    const second = Uint8Array.of(0x46, 0x55, 0x4e, 0x98, 0x01, 0x7c, 0x00, 0x00);
    expect(sanitizePresetNameBytes(first)).toBe("TINC2,");
    expect(sanitizePresetNameBytes(second)).toBe("FUN|");
    expect(decodePresetName(160, Uint8Array.of(0xa0, ...first))).toBe("TINC2,");
  });
});

describe("preset names", () => {
  it("encodes the verified ID plus ASCII name payload", () => {
    expect(Array.from(encodePresetName(161, "TEST_123"))).toEqual([
      0xa1, 0x54, 0x45, 0x53, 0x54, 0x5f, 0x31, 0x32, 0x33,
    ]);
  });

  it("keeps only word characters and eight characters", () => {
    expect(sanitizePresetNameInput("My preset!")).toBe("Mypreset");
    expect(sanitizePresetNameInput("ABCDEFGHIJ")).toBe("ABCDEFGH");
    expect(() => encodePresetName(161, "---")).toThrow();
  });
});

describe("preset JSON import", () => {
  const bands: EqBand[] = [
    { position: 0, gain: 3.7, frequency: 15000, qValue: 3.81, filterType: 0 },
    { position: 1, gain: -2.4, frequency: 98, qValue: 0.49, filterType: 0 },
  ];
  const valid = {
    app: "Tiny Control",
    schemaVersion: PRESET_FILE_VERSION,
    globalGain: 7,
    bands,
  };

  it("accepts a Tiny Control export", () => {
    expect(parsePresetFile(JSON.stringify(valid), 2)).toEqual({
      bands,
      globalGain: 7,
    });
  });

  it("rejects malformed and foreign files", () => {
    expect(() => parsePresetFile("{", 2)).toThrow("not valid JSON");
    expect(() =>
      parsePresetFile(JSON.stringify({ ...valid, app: "Other" }), 2),
    ).toThrow("Tiny Control");
    expect(() =>
      parsePresetFile(JSON.stringify({ ...valid, schemaVersion: 2 }), 2),
    ).toThrow("Unsupported preset file version");
  });

  it("rejects a file with the wrong band count or positions", () => {
    expect(() => parsePresetFile(JSON.stringify(valid), 10)).toThrow(
      "exactly 10 bands",
    );
    const badPosition = {
      ...valid,
      bands: [bands[0], { ...bands[1], position: 0 }],
    };
    expect(() => parsePresetFile(JSON.stringify(badPosition), 2)).toThrow(
      "position 1",
    );
  });

  it("rejects out-of-range values", () => {
    expect(() =>
      parsePresetFile(JSON.stringify({ ...valid, globalGain: 13 }), 2),
    ).toThrow("global gain");
    const badGain = {
      ...valid,
      bands: [{ ...bands[0], gain: 13 }, bands[1]],
    };
    expect(() => parsePresetFile(JSON.stringify(badGain), 2)).toThrow(
      "Band 1",
    );
  });
});

describe("SquigLink text import", () => {
  const file = [
    "Preamp: -1.9803 dB",
    "Filter 1: ON PK Fc 21 Hz Gain 0.7 dB Q 5.4",
    "Filter 2: ON PK Fc 98 Hz Gain -2.4 dB Q 0.5",
    "Filter 3: ON PK Fc 160 Hz Gain -0.9 dB Q 2.8",
    "Filter 4: ON PK Fc 530 Hz Gain 2.2 dB Q 0.7",
    "Filter 5: ON PK Fc 5500 Hz Gain -2.9 dB Q 4.8",
    "Filter 6: ON PK Fc 7000 Hz Gain 5.8 dB Q 2.9",
    "Filter 7: ON PK Fc 7100 Hz Gain -3.1 dB Q 0.4",
    "Filter 8: ON PK Fc 9100 Hz Gain -5.6 dB Q 6.2",
    "Filter 9: ON PK Fc 13000 Hz Gain -7.5 dB Q 6.8",
    "Filter 10: ON PK Fc 15000 Hz Gain 3.7 dB Q 3.8",
  ].join("\r\n") + "\r\n";

  it("parses the SquigLink C2 filter file", () => {
    const draft = parseSquiglinkText(file, 10);
    expect(draft.globalGain).toBe(-2);
    expect(draft.bands).toEqual([
      { position: 0, gain: 0.7, frequency: 21, qValue: 5.4, filterType: 0 },
      { position: 1, gain: -2.4, frequency: 98, qValue: 0.5, filterType: 0 },
      { position: 2, gain: -0.9, frequency: 160, qValue: 2.8, filterType: 0 },
      { position: 3, gain: 2.2, frequency: 530, qValue: 0.7, filterType: 0 },
      { position: 4, gain: -2.9, frequency: 5500, qValue: 4.8, filterType: 0 },
      { position: 5, gain: 5.8, frequency: 7000, qValue: 2.9, filterType: 0 },
      { position: 6, gain: -3.1, frequency: 7100, qValue: 0.4, filterType: 0 },
      { position: 7, gain: -5.6, frequency: 9100, qValue: 6.2, filterType: 0 },
      { position: 8, gain: -7.5, frequency: 13000, qValue: 6.8, filterType: 0 },
      { position: 9, gain: 3.7, frequency: 15000, qValue: 3.8, filterType: 0 },
    ]);
  });

  it("maps shelf filters and fills unused bands flat", () => {
    const text = [
      "Preamp: 1.2 dB",
      "Filter 1: OFF PK Fc 100 Hz Gain 3 dB Q 1",
      "Filter 2: ON LSC Fc 105 Hz Gain 3.3 dB Q 0.7",
      "Filter 3: ON HSC Fc 10000 Hz Gain -4.5 dB",
      "Filter 4: ON PEAK Fc 1788 Hz Gain -3 dB Q 0.66",
    ].join("\n");
    expect(parseSquiglinkText(text, 4)).toEqual({
      globalGain: 1.2,
      bands: [
        { position: 0, gain: 0, frequency: 31, qValue: 1.41, filterType: 0 },
        { position: 1, gain: 3.3, frequency: 105, qValue: 0.7, filterType: 1 },
        { position: 2, gain: -4.5, frequency: 10000, qValue: 0.71, filterType: 2 },
        { position: 3, gain: -3, frequency: 1788, qValue: 0.66, filterType: 0 },
      ],
    });
  });

  it("rejects unsupported types and too many filters", () => {
    expect(() =>
      parseSquiglinkText("Filter 1: ON LP Fc 100 Hz Gain 0 dB Q 0.7", 10),
    ).toThrow("unsupported type LP");
    const tooMany = Array.from(
      { length: 11 },
      (_, index) =>
        `Filter ${index + 1}: ON PK Fc ${100 * (index + 1)} Hz Gain 0 dB Q 1`,
    ).join("\n");
    expect(() => parseSquiglinkText(tooMany, 10)).toThrow(
      "outside the 10 bands",
    );
  });

  it("rejects empty and malformed files", () => {
    expect(() => parseSquiglinkText("", 10)).toThrow("empty");
    expect(() =>
      parseSquiglinkText("Filter 1: ON PK Fc 100 Hz Gain 0 dB Q 1", 10),
    ).not.toThrow();
    expect(() =>
      parseSquiglinkText("Not a filter line", 10),
    ).toThrow("Line 1");
  });
});
