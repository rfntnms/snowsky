/** TINY A identity, command IDs, UI metadata, and payload codecs. */

export const TINY_A_VENDOR_ID = 0x2972;
export const TINY_A_PRODUCT_ID = 0x0147;
export const TINY_A_UAC1_PRODUCT_ID = 0x0146;
export const REPORT_ID = 7;
export const REPORT_PAYLOAD_LENGTH = 63;
export const EXPECTED_FIRMWARE = "1.3.0";

export const COMMAND = {
  VOL_MAX: 0x01,
  VOL_OUTPUT: 0x02,
  FILTER_MODE: 0x04,
  VOL_BALANCE: 0x07,
  VOL_OUTPUT_SWITCH: 0x08,
  FIRMWARE_VERSION: 0x0b,
  PEQ_PARAMS: 0x15,
  PEQ_PRE: 0x16,
  GLOBAL_GAIN: 0x17,
  PEQ_COUNT: 0x18,
  PEQ_SAVE: 0x19,
  PEQ_SWITCH: 0x1a,
  RESET_PRE: 0x1b,
  UAC_VERSION: 0x20,
  RESET_TO_FACTORY: 0x21,
  PEQ_NAME: 0x30,
  LED_CTRL: 0x33,
} as const;

export type FilterType = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface FilterOption {
  value: FilterType;
  short: string;
  label: string;
}

export const FILTER_OPTIONS: readonly FilterOption[] = [
  { value: 0, short: "P", label: "Peak" },
  { value: 1, short: "LS", label: "Low shelf" },
  { value: 2, short: "HS", label: "High shelf" },
  { value: 3, short: "BP", label: "Band pass" },
  { value: 4, short: "LP", label: "Low pass" },
  { value: 5, short: "HP", label: "High pass" },
  { value: 6, short: "AP", label: "All pass" },
] as const;

export const GAIN_MIN = -12;
export const GAIN_MAX = 12;
export const FREQUENCY_MIN = 20;
export const FREQUENCY_MAX = 20000;
export const Q_MIN = 0.25;
export const Q_MAX = 8;
export const VOLUME_MIN = 0;
export const VOLUME_MAX = 60;

export interface EqBand {
  position: number;
  gain: number;
  frequency: number;
  qValue: number;
  filterType: FilterType;
}

export interface EqDraft {
  bands: EqBand[];
  globalGain: number;
}

export interface UserPresetOption {
  id: number;
  name: string | null;
}

export interface PresetOption {
  id: number;
  label: string;
  kind: "factory" | "user" | "close";
  name?: string;
}

export interface TinyADeviceInfo {
  productName: string;
  vendorId: number;
  productId: number;
  opened: boolean;
  reportIds: {
    input: number[];
    output: number[];
  };
}

export interface TinyASnapshot {
  firmware: number[];
  firmwareLabel: string;
  eqCount: number;
  activePreset: number;
  globalGain: number;
  bands: EqBand[];
  volume: number | null;
  uacVersion: number | null;
  presetNames: Record<number, string>;
}

export const FACTORY_PRESETS: readonly { id: number; label: string }[] = [
  { id: 0, label: "Jazz" },
  { id: 1, label: "Pop" },
  { id: 2, label: "Rock" },
  { id: 3, label: "Dance" },
  { id: 4, label: "R&B" },
  { id: 5, label: "Classic" },
  { id: 6, label: "Hip-Hop" },
] as const;

export const USER_PRESET_IDS = [160, 161, 162] as const;
export const CLOSE_PRESET_ID = 240;
export const PRESET_FILE_VERSION = 1;
export const PRESET_NAME_MAX_LENGTH = 8;
const USER_PRESET_SET = new Set<number>(USER_PRESET_IDS);

export function isUserPresetId(id: number): boolean {
  return USER_PRESET_SET.has(id);
}

export function isTinyAProductId(productId: number): boolean {
  return productId === TINY_A_PRODUCT_ID || productId === TINY_A_UAC1_PRODUCT_ID;
}

export function presetKind(id: number): "factory" | "user" | "close" | "unknown" {
  if (isUserPresetId(id)) return "user";
  if (id === CLOSE_PRESET_ID) return "close";
  if (FACTORY_PRESETS.some((preset) => preset.id === id)) return "factory";
  return "unknown";
}

export function sanitizePresetNameBytes(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = Array.from(bytes)
      .filter((byte) => byte >= 0x20 && byte <= 0x7e)
      .map((byte) => String.fromCharCode(byte))
      .join("");
  }
  return text
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .replace(/\uFFFD/g, "")
    .trim();
}

export function sanitizePresetNameInput(name: string): string {
  return name.replace(/[^A-Za-z0-9_]/g, "").slice(0, PRESET_NAME_MAX_LENGTH);
}

export function presetLabel(id: number, names: Record<number, string> = {}): string {
  const factory = FACTORY_PRESETS.find((preset) => preset.id === id);
  if (factory) return factory.label;
  if (id === CLOSE_PRESET_ID) return "Close EQ";
  if (isUserPresetId(id)) {
    const userIndex = USER_PRESET_IDS.indexOf(id as (typeof USER_PRESET_IDS)[number]) + 1;
    const name = names[id];
    return name ? `User ${userIndex} · ${name}` : `User ${userIndex}`;
  }
  return `Preset ${id} (unrecognized)`;
}

export function buildPresetOptions(names: Record<number, string> = {}): PresetOption[] {
  const options: PresetOption[] = FACTORY_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.label,
    kind: "factory" as const,
  }));
  for (const id of USER_PRESET_IDS) {
    const name = names[id] || null;
    const userIndex = USER_PRESET_IDS.indexOf(id) + 1;
    options.push({
      id,
      label: name ? `User ${userIndex} · ${name}` : `User ${userIndex}`,
      kind: "user",
      name: name ?? undefined,
    });
  }
  options.push({ id: CLOSE_PRESET_ID, label: "Close EQ", kind: "close" });
  return options;
}

export function firmwareLabel(bytes: number[]): string {
  if (bytes.length === 0) return "Unknown";
  const isAscii = bytes.every((byte) => byte >= 0x20 && byte <= 0x7e);
  if (isAscii) return new TextDecoder().decode(Uint8Array.from(bytes)).replace(/\0+$/g, "");
  return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join(".");
}

export function decodeFirmwareLabel(payload: Uint8Array): string {
  const bytes = Array.from(payload);
  if (bytes.length === 3 && bytes.every((byte) => byte <= 0x0f)) {
    return bytes.join(".");
  }
  return firmwareLabel(bytes);
}

function dataView(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

export function decodeGain(payload: Uint8Array): number {
  if (payload.length < 2) throw new Error("Gain payload is too short");
  return dataView(payload).getInt16(0, false) / 10;
}

export function encodeGain(gain: number): Uint8Array {
  if (!Number.isFinite(gain) || gain < GAIN_MIN || gain > GAIN_MAX) {
    throw new RangeError(`Gain must be between ${GAIN_MIN} and ${GAIN_MAX} dB`);
  }
  const output = new Uint8Array(2);
  new DataView(output.buffer).setInt16(0, Math.round(gain * 10), false);
  return output;
}

export function decodeBand(payload: Uint8Array): EqBand {
  if (payload.length < 8) throw new Error("PEQ band payload is too short");
  const view = dataView(payload);
  const filterType = payload[7] as FilterType;
  if (filterType > 6) throw new Error(`Unknown filter type ${filterType}`);
  return {
    position: payload[0],
    gain: view.getInt16(1, false) / 10,
    frequency: view.getUint16(3, false),
    qValue: view.getUint16(5, false) / 100,
    filterType,
  };
}

export function normalizeBand(band: EqBand): EqBand {
  if (!Number.isInteger(band.position) || band.position < 0 || band.position > 0xff) {
    throw new RangeError("Band position must be an integer byte");
  }
  if (!Number.isFinite(band.gain) || band.gain < GAIN_MIN || band.gain > GAIN_MAX) {
    throw new RangeError(`Band gain must be between ${GAIN_MIN} and ${GAIN_MAX} dB`);
  }
  if (
    !Number.isFinite(band.frequency) ||
    band.frequency < FREQUENCY_MIN ||
    band.frequency > FREQUENCY_MAX
  ) {
    throw new RangeError(`Frequency must be between ${FREQUENCY_MIN} and ${FREQUENCY_MAX} Hz`);
  }
  if (!Number.isFinite(band.qValue) || band.qValue < Q_MIN || band.qValue > Q_MAX) {
    throw new RangeError(`Q must be between ${Q_MIN} and ${Q_MAX}`);
  }
  if (!Number.isInteger(band.filterType) || band.filterType < 0 || band.filterType > 6) {
    throw new RangeError("Unknown filter type");
  }
  return {
    position: band.position,
    gain: Math.round(band.gain * 10) / 10,
    frequency: Math.round(band.frequency),
    qValue: Math.round(band.qValue * 100) / 100,
    filterType: band.filterType,
  };
}

export function encodeBand(band: EqBand): Uint8Array {
  const normalized = normalizeBand(band);
  const output = new Uint8Array(8);
  const view = new DataView(output.buffer);
  output[0] = normalized.position;
  view.setInt16(1, Math.round(normalized.gain * 10), false);
  view.setUint16(3, normalized.frequency, false);
  view.setUint16(5, Math.round(normalized.qValue * 100), false);
  output[7] = normalized.filterType;
  return output;
}

export function bandsEquivalent(a: EqBand, b: EqBand): boolean {
  return (
    a.position === b.position &&
    Math.abs(a.gain - b.gain) <= 0.11 &&
    Math.abs(a.frequency - b.frequency) <= 1 &&
    // The dongle can read a high-Q value back up to ~0.02 higher than the
    // value written (observed 6.82 -> 6.84 and 6.22 -> 6.24 on firmware 1.3.0).
    Math.abs(a.qValue - b.qValue) <= 0.031 &&
    a.filterType === b.filterType
  );
}

export function encodePresetId(id: number): Uint8Array {
  if (!Number.isInteger(id) || id < 0 || id > 0xff) {
    throw new RangeError("Preset ID must fit in one byte for TINY A");
  }
  return Uint8Array.of(id);
}

export function encodePresetName(presetId: number, name: string): Uint8Array {
  const clean = sanitizePresetNameInput(name);
  if (clean.length === 0) {
    throw new RangeError("Preset name needs at least one letter, digit, or underscore");
  }
  const idBytes = encodePresetId(presetId);
  const nameBytes = new TextEncoder().encode(clean);
  const payload = new Uint8Array(idBytes.length + nameBytes.length);
  payload.set(idBytes);
  payload.set(nameBytes, idBytes.length);
  return payload;
}

export function decodePresetId(payload: Uint8Array): number {
  if (payload.length === 0) throw new Error("Preset reply has no payload");
  if (payload.length === 1) return payload[0];
  return dataView(payload).getUint16(0, false);
}

export function encodeVolume(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < VOLUME_MIN || value > VOLUME_MAX) {
    throw new RangeError(`Volume must be an integer from ${VOLUME_MIN} to ${VOLUME_MAX}`);
  }
  return Uint8Array.of(value);
}

export function decodeVolume(payload: Uint8Array): number {
  if (payload.length === 0) throw new Error("Volume reply has no payload");
  return payload[0];
}

export function decodeUacVersion(payload: Uint8Array): number {
  if (payload.length === 0) throw new Error("UAC reply has no payload");
  return payload[0];
}

export function encodeUacVersion(value: 0 | 1): Uint8Array {
  return Uint8Array.of(value);
}

export function decodePresetName(presetId: number, payload: Uint8Array): string {
  if (payload.length === 0) return "";
  const hasIdPrefix = payload[0] === presetId && payload.length > 1;
  return sanitizePresetNameBytes(hasIdPrefix ? payload.slice(1) : payload);
}

export function formatGain(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(1)} dB`;
}

export function formatFrequency(value: number): string {
  if (value >= 1000) {
    const khz = value / 1000;
    return `${Number.isInteger(khz) ? khz.toFixed(0) : khz.toFixed(1)} kHz`;
  }
  return `${Math.round(value)} Hz`;
}

export function formatQ(value: number): string {
  return value.toFixed(2).replace(/0+$/, "").replace(/\.$/, ".0");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parsePresetFile(text: string, bandCount: number): EqDraft {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }
  if (!isRecord(raw)) {
    throw new Error("The selected file does not contain a preset.");
  }
  if (raw.app !== "Tiny Control") {
    throw new Error("Choose a JSON file exported by Tiny Control.");
  }
  if (
    raw.schemaVersion !== undefined &&
    raw.schemaVersion !== PRESET_FILE_VERSION
  ) {
    throw new Error(`Unsupported preset file version: ${String(raw.schemaVersion)}.`);
  }
  if (
    typeof raw.globalGain !== "number" ||
    !Number.isFinite(raw.globalGain) ||
    raw.globalGain < GAIN_MIN ||
    raw.globalGain > GAIN_MAX
  ) {
    throw new Error("The imported global gain must be between -12 and +12 dB.");
  }
  if (!Array.isArray(raw.bands) || raw.bands.length !== bandCount) {
    throw new Error(`The imported file must contain exactly ${bandCount} bands.`);
  }
  const bands = raw.bands.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Band ${index + 1} is not an object.`);
    }
    if (
      typeof item.position !== "number" ||
      !Number.isInteger(item.position) ||
      item.position !== index
    ) {
      throw new Error(`Band ${index + 1} must have position ${index}.`);
    }
    try {
      return normalizeBand({
        position: item.position,
        gain: item.gain as number,
        frequency: item.frequency as number,
        qValue: item.qValue as number,
        filterType: item.filterType as FilterType,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Band ${index + 1}: ${message}.`);
    }
  });
  return { bands, globalGain: Math.round(raw.globalGain * 10) / 10 };
}

export function filterLabel(value: FilterType): string {
  return FILTER_OPTIONS.find((option) => option.value === value)?.label ?? "Unknown";
}

export function filterShortLabel(value: FilterType): string {
  return FILTER_OPTIONS.find((option) => option.value === value)?.short ?? "?";
}

export function uacLabel(value: number | null): string {
  if (value === 0) return "UAC 1.0";
  if (value === 1) return "UAC 2.0";
  return "Unknown";
}
