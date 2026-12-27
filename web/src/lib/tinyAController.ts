import {
  buildFrame,
  padReport,
  parseReply,
  toHex,
  type Direction,
  type ParsedReply,
} from "./protocol";
import {
  COMMAND,
  EXPECTED_FIRMWARE,
  REPORT_ID,
  REPORT_PAYLOAD_LENGTH,
  TINY_A_PRODUCT_ID,
  TINY_A_UAC1_PRODUCT_ID,
  TINY_A_VENDOR_ID,
  USER_PRESET_IDS,
  decodeBand,
  decodeFirmwareLabel,
  decodeGain,
  decodePresetId,
  decodePresetName,
  decodeUacVersion,
  decodeVolume,
  encodeBand,
  encodeGain,
  encodePresetId,
  encodePresetName,
  encodeUacVersion,
  encodeVolume,
  isUserPresetId,
  isTinyAProductId,
  normalizeBand,
  type EqBand,
  type TinyADeviceInfo,
  type TinyASnapshot,
} from "./tinyA";

export type LogLevel = "tx" | "rx" | "info" | "error" | "notice";

export interface LogEntry {
  id: number;
  time: number;
  level: LogLevel;
  message: string;
  hex?: string;
}

export interface ControllerCallbacks {
  onLog?: (entry: LogEntry) => void;
  onDisconnect?: () => void;
}

export interface SetResult {
  acknowledged: boolean;
  reply?: ParsedReply;
}

export interface PresetSwitchResult {
  acknowledged: boolean;
  confirmed: boolean;
  activePreset: number | null;
}

export interface BandWriteResult {
  readBack: EqBand[];
  mismatches: EqBand[];
}

export interface VolumeWriteResult {
  acknowledged: boolean;
  readBack: number | null;
  confirmed: boolean;
}

export interface UacWriteResult {
  acknowledged: boolean;
  readBack: number | null;
  confirmed: boolean;
}

interface PendingRequest {
  kind: Direction;
  command: number;
  resolve: (reply: ParsedReply) => void;
  reject: (error: Error) => void;
  timer: number;
}

const GET_TIMEOUT_MS = 2200;
const SET_TIMEOUT_MS = 2400;
const OPTIONAL_TIMEOUT_MS = 1400;
const PRESET_SETTLE_TIMEOUT_MS = 15000;

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function flattenCollections(collections: HIDCollectionInfo[]): HIDCollectionInfo[] {
  const output: HIDCollectionInfo[] = [];
  const visit = (collection: HIDCollectionInfo) => {
    output.push(collection);
    for (const child of collection.children ?? []) visit(child);
  };
  for (const collection of collections) visit(collection);
  return output;
}

function reportIds(device: HIDDevice): TinyADeviceInfo["reportIds"] {
  const input = new Set<number>();
  const output = new Set<number>();
  for (const collection of flattenCollections(device.collections ?? [])) {
    for (const report of collection.inputReports ?? []) input.add(report.reportId ?? 0);
    for (const report of collection.outputReports ?? []) output.add(report.reportId ?? 0);
  }
  return { input: [...input].sort((a, b) => a - b), output: [...output].sort((a, b) => a - b) };
}

function isTinyA(device: HIDDevice): boolean {
  return (
    device.vendorId === TINY_A_VENDOR_ID &&
    isTinyAProductId(device.productId) &&
    /SNOWSKY TINY A/i.test(device.productName)
  );
}

function trimTrailingZeros(bytes: Uint8Array): Uint8Array {
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end -= 1;
  return bytes.subarray(0, end);
}

function bandMatches(expected: EqBand, actual: EqBand): boolean {
  return (
    expected.position === actual.position &&
    Math.abs(expected.gain - actual.gain) <= 0.11 &&
    Math.abs(expected.frequency - actual.frequency) <= 1 &&
    Math.abs(expected.qValue - actual.qValue) <= 0.031 &&
    expected.filterType === actual.filterType
  );
}

export class TinyAController {
  private device: HIDDevice | null = null;
  private sequence = 0;
  private pending: PendingRequest | null = null;
  private requestTail: Promise<unknown> = Promise.resolve();
  private logId = 0;
  private callbacks: ControllerCallbacks;

  constructor(callbacks: ControllerCallbacks = {}) {
    this.callbacks = callbacks;
  }

  get supported(): boolean {
    return typeof navigator !== "undefined" && "hid" in navigator;
  }

  get isConnected(): boolean {
    return this.device !== null && this.device.opened;
  }

  getDeviceInfo(): TinyADeviceInfo | null {
    if (!this.device) return null;
    return {
      productName: this.device.productName,
      vendorId: this.device.vendorId,
      productId: this.device.productId,
      opened: this.device.opened,
      reportIds: reportIds(this.device),
    };
  }

  async findPreviouslyGranted(): Promise<HIDDevice | null> {
    if (!this.supported) return null;
    const devices = await navigator.hid.getDevices();
    return devices.find((device) => isTinyA(device)) ?? null;
  }

  async connectNew(): Promise<TinyADeviceInfo> {
    if (!this.supported) {
      throw new Error(
        "WebHID is not available in this browser. Use desktop Chrome or Edge over HTTPS or localhost.",
      );
    }
    const devices = await navigator.hid.requestDevice({
      filters: [
        { vendorId: TINY_A_VENDOR_ID, productId: TINY_A_PRODUCT_ID },
        { vendorId: TINY_A_VENDOR_ID, productId: TINY_A_UAC1_PRODUCT_ID },
      ],
    });
    const device = devices.find((candidate) => isTinyA(candidate));
    if (!device) {
      throw new Error("No matching SNOWSKY TINY A was selected.");
    }
    return this.attach(device);
  }

  async connectPreviouslyGranted(): Promise<TinyADeviceInfo | null> {
    const device = await this.findPreviouslyGranted();
    if (!device) return null;
    return this.attach(device);
  }

  private async attach(device: HIDDevice): Promise<TinyADeviceInfo> {
    if (this.device && this.device !== device) {
      await this.disconnect();
    }
    if (!isTinyA(device)) {
      throw new Error("This is not the supported SNOWSKY TINY A USB device.");
    }
    const ids = reportIds(device);
    if (!ids.input.includes(REPORT_ID) || !ids.output.includes(REPORT_ID)) {
      throw new Error(
        "The selected HID interface does not expose the expected Report ID 7 input/output pair.",
      );
    }
    if (!device.opened) {
      try {
        await device.open();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(
          `Could not open the HID interface (${message}). Close FiiO Control or another tab that may be using the dongle, then try again.`,
        );
      }
    }

    this.device = device;
    this.sequence = 0;
    device.addEventListener("inputreport", this.handleInputReport);
    navigator.hid.addEventListener("disconnect", this.handleNativeDisconnect);
    this.log("info", `Connected to ${device.productName} (Report ID ${REPORT_ID}).`);
    return this.getDeviceInfo() as TinyADeviceInfo;
  }

  async disconnect(): Promise<void> {
    const device = this.device;
    if (!device) return;
    this.device = null;
    this.failPending(new Error("Disconnected"));
    device.removeEventListener("inputreport", this.handleInputReport);
    if (this.supported) {
      navigator.hid.removeEventListener("disconnect", this.handleNativeDisconnect);
    }
    if (device.opened) {
      try {
        await device.close();
      } catch (error) {
        this.log("error", `Could not close the HID device cleanly: ${String(error)}`);
      }
    }
    this.log("info", "Disconnected.");
  }

  private handleNativeDisconnect = (event: HIDConnectionEvent): void => {
    if (!this.device || event.device !== this.device) return;
    const device = this.device;
    this.device = null;
    device.removeEventListener("inputreport", this.handleInputReport);
    this.failPending(new Error("The TINY A disconnected."));
    this.log("error", "The TINY A disconnected.");
    this.callbacks.onDisconnect?.();
  };

  private failPending(error: Error): void {
    const pending = this.pending;
    if (!pending) return;
    this.pending = null;
    window.clearTimeout(pending.timer);
    pending.reject(error);
  }

  private nextSequence(): number {
    const value = this.sequence;
    this.sequence = (this.sequence + 1) & 0xffff;
    return value;
  }

  private log(level: LogLevel, message: string, hex?: string): void {
    this.callbacks.onLog?.({
      id: ++this.logId,
      time: Date.now(),
      level,
      message,
      hex,
    });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.requestTail.then(task, task);
    this.requestTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private handleInputReport = (event: HIDInputReportEvent): void => {
    if (event.reportId !== REPORT_ID) return;
    const reply = parseReply(event.data);
    if (!reply) {
      this.log("rx", `Unrecognized report on ID ${event.reportId}.`, toHex(trimTrailingZeros(new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength))));
      return;
    }

    const commandText = reply.command === null
      ? "unknown"
      : `0x${reply.command.toString(16).padStart(2, "0")}`;
    const label = reply.direction === "get"
      ? "GET"
      : reply.direction === "set"
        ? "SET"
        : "ACK";
    this.log(
      "rx",
      `RX ${label} ${commandText} payload=${toHex(reply.payload)} (${reply.framing})`,
      toHex(trimTrailingZeros(reply.raw)),
    );

    const pending = this.pending;
    if (!pending) {
      return;
    }
    const matches =
      pending.kind === "get"
        ? reply.direction === "get" && reply.command === pending.command
        : reply.direction === "ack" ||
          (reply.command === pending.command &&
            (reply.direction === "set" || reply.direction === "get"));
    if (!matches) return;
    this.pending = null;
    window.clearTimeout(pending.timer);
    pending.resolve(reply);
  };

  private sendFrame(direction: Direction, command: number, payload: Uint8Array): Promise<void> {
    const device = this.device;
    if (!device || !device.opened) {
      return Promise.reject(new Error("TINY A is not connected."));
    }
    const frame = buildFrame(direction, command, payload, this.nextSequence());
    this.log(
      "tx",
      `TX ${direction.toUpperCase()} 0x${command.toString(16).padStart(2, "0")}${payload.length ? ` payload=${toHex(payload)}` : ""}`,
      toHex(frame),
    );
    return device.sendReport(REPORT_ID, padReport(frame, REPORT_PAYLOAD_LENGTH));
  }

  private requestGet(
    command: number,
    payload: Uint8Array = new Uint8Array(),
    timeoutMs = GET_TIMEOUT_MS,
  ): Promise<ParsedReply> {
    return this.enqueue(async () => {
      if (!this.device || !this.device.opened) throw new Error("TINY A is not connected.");
      const response = new Promise<ParsedReply>((resolve, reject) => {
        const pending: PendingRequest = {
          kind: "get",
          command,
          resolve,
          reject,
          timer: 0,
        };
        pending.timer = window.setTimeout(() => {
          if (this.pending !== pending) return;
          this.pending = null;
          reject(new Error(`Timed out waiting for 0x${command.toString(16)} reply.`));
        }, timeoutMs);
        this.pending = pending;
      });
      try {
        await this.sendFrame("get", command, payload);
      } catch (error) {
        if (this.pending) {
          const pending = this.pending;
          this.pending = null;
          window.clearTimeout(pending.timer);
        }
        throw error;
      }
      return response;
    });
  }

  private requestSet(
    command: number,
    payload: Uint8Array,
    waitForAck = true,
    timeoutMs = SET_TIMEOUT_MS,
  ): Promise<SetResult> {
    return this.enqueue(async () => {
      if (!this.device || !this.device.opened) throw new Error("TINY A is not connected.");
      if (!waitForAck) {
        await this.sendFrame("set", command, payload);
        await delay(55);
        return { acknowledged: false };
      }
      const response = new Promise<SetResult>((resolve, reject) => {
        const pending: PendingRequest = {
          kind: "set",
          command,
          resolve: (reply) => resolve({ acknowledged: true, reply }),
          reject,
          timer: 0,
        };
        pending.timer = window.setTimeout(() => {
          if (this.pending !== pending) return;
          this.pending = null;
          resolve({ acknowledged: false });
        }, timeoutMs);
        this.pending = pending;
      });
      try {
        await this.sendFrame("set", command, payload);
      } catch (error) {
        if (this.pending) {
          const pending = this.pending;
          this.pending = null;
          window.clearTimeout(pending.timer);
        }
        throw error;
      }
      return response;
    });
  }

  async getFirmware(): Promise<number[]> {
    const reply = await this.requestGet(COMMAND.FIRMWARE_VERSION);
    return Array.from(reply.payload);
  }

  async getEqCount(): Promise<number> {
    const reply = await this.requestGet(COMMAND.PEQ_COUNT);
    if (reply.payload.length === 0) throw new Error("Empty PEQ band count reply.");
    return reply.payload[0];
  }

  async getActivePreset(): Promise<number> {
    const reply = await this.requestGet(COMMAND.PEQ_PRE);
    return decodePresetId(reply.payload);
  }

  async getGlobalGain(): Promise<number> {
    const reply = await this.requestGet(COMMAND.GLOBAL_GAIN);
    return decodeGain(reply.payload);
  }

  async getBand(position: number): Promise<EqBand> {
    const reply = await this.requestGet(COMMAND.PEQ_PARAMS, Uint8Array.of(position));
    return decodeBand(reply.payload);
  }

  async getVolume(): Promise<number> {
    const reply = await this.requestGet(COMMAND.VOL_OUTPUT, undefined, OPTIONAL_TIMEOUT_MS);
    return decodeVolume(reply.payload);
  }

  async getUacVersion(): Promise<number> {
    const reply = await this.requestGet(COMMAND.UAC_VERSION, undefined, OPTIONAL_TIMEOUT_MS);
    return decodeUacVersion(reply.payload);
  }

  async getPresetName(presetId: number): Promise<string> {
    const reply = await this.requestGet(COMMAND.PEQ_NAME, encodePresetId(presetId), OPTIONAL_TIMEOUT_MS);
    return decodePresetName(presetId, reply.payload);
  }

  async setPresetName(presetId: number, name: string): Promise<SetResult> {
    return this.requestSet(COMMAND.PEQ_NAME, encodePresetName(presetId, name), true, 3000);
  }

  async readSnapshot(): Promise<TinyASnapshot> {
    const firmware = await this.getFirmware();
    const eqCount = await this.getEqCount();
    if (!Number.isInteger(eqCount) || eqCount < 1 || eqCount > 32) {
      throw new Error(`Unexpected EQ band count: ${eqCount}`);
    }
    const activePreset = await this.getActivePreset();
    const globalGain = await this.getGlobalGain();
    const bands: EqBand[] = [];
    for (let position = 0; position < eqCount; position += 1) {
      bands.push(await this.getBand(position));
    }

    let volume: number | null = null;
    try {
      volume = await this.getVolume();
    } catch (error) {
      this.log("notice", `Volume read unavailable: ${String(error)}`);
    }

    let uacVersion: number | null = null;
    try {
      uacVersion = await this.getUacVersion();
    } catch (error) {
      this.log("notice", `UAC status read unavailable: ${String(error)}`);
    }

    const presetNames: Record<number, string> = {};
    for (const id of USER_PRESET_IDS) {
      try {
        presetNames[id] = await this.getPresetName(id);
      } catch {
        // A preset-name read is optional; keep the rest of the snapshot.
      }
    }

    return {
      firmware,
      firmwareLabel: decodeFirmwareLabel(Uint8Array.from(firmware)),
      eqCount,
      activePreset,
      globalGain,
      bands,
      volume,
      uacVersion,
      presetNames,
    };
  }

  async writeBands(bands: EqBand[]): Promise<BandWriteResult> {
    if (bands.length === 0) return { readBack: [], mismatches: [] };
    const normalized = bands.map((band) => normalizeBand(band));
    for (const band of normalized) {
      await this.requestSet(COMMAND.PEQ_PARAMS, encodeBand(band), false);
    }
    await delay(90);
    const readBack: EqBand[] = [];
    const mismatches: EqBand[] = [];
    for (const band of normalized) {
      const actual = await this.getBand(band.position);
      readBack.push(actual);
      if (!bandMatches(band, actual)) mismatches.push(band);
    }
    return { readBack, mismatches };
  }

  async writeGlobalGain(gain: number): Promise<{ readBack: number; matches: boolean }> {
    const encoded = encodeGain(gain);
    await this.requestSet(COMMAND.GLOBAL_GAIN, encoded, true);
    await delay(70);
    const readBack = await this.getGlobalGain();
    return { readBack, matches: Math.abs(readBack - Math.round(gain * 10) / 10) <= 0.11 };
  }

  async setPreset(presetId: number): Promise<PresetSwitchResult> {
    const result = await this.requestSet(COMMAND.PEQ_PRE, encodePresetId(presetId), true, 2600);
    const deadline = Date.now() + PRESET_SETTLE_TIMEOUT_MS;
    let activePreset: number | null = null;
    while (Date.now() < deadline && this.isConnected) {
      await delay(450);
      try {
        activePreset = await this.getActivePreset();
      } catch {
        if (!this.isConnected) break;
        continue;
      }
      if (activePreset === presetId) break;
    }
    return {
      acknowledged: result.acknowledged,
      confirmed: activePreset === presetId,
      activePreset,
    };
  }

  async setVolume(value: number): Promise<VolumeWriteResult> {
    const result = await this.requestSet(COMMAND.VOL_OUTPUT, encodeVolume(value), true);
    await delay(90);
    let readBack: number | null = null;
    try {
      readBack = await this.getVolume();
    } catch {
      readBack = null;
    }
    return {
      acknowledged: result.acknowledged,
      readBack,
      confirmed: readBack === value,
    };
  }

  async setUacVersion(value: 0 | 1): Promise<UacWriteResult> {
    try {
      const result = await this.requestSet(COMMAND.UAC_VERSION, encodeUacVersion(value), true, 3000);
      await delay(700);
      let readBack: number | null = null;
      if (this.isConnected) {
        try {
          readBack = await this.getUacVersion();
        } catch {
          readBack = null;
        }
      }
      return {
        acknowledged: result.acknowledged,
        readBack,
        confirmed: readBack === value,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `UAC switch re-enumerated the dongle (${message}). Reconnect to the new USB PID (UAC 1.0: 0x0146, UAC 2.0: 0x0147). If it does not return, replug it; if it still fails, restore UAC 2.0 from the FiiO Android app.`,
      );
    }
  }

  async savePreset(presetId: number): Promise<SetResult> {
    return this.requestSet(COMMAND.PEQ_SAVE, encodePresetId(presetId), true, 3200);
  }

  async resetCurrentPreset(): Promise<SetResult> {
    return this.requestSet(COMMAND.RESET_PRE, new Uint8Array(), true, 3200);
  }

  isUserPreset(presetId: number): boolean {
    return isUserPresetId(presetId);
  }

  expectedFirmware(): string {
    return EXPECTED_FIRMWARE;
  }
}
