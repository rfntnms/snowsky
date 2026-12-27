/**
 * Frame codec for the FiiO / SnowSky vendor HID control channel.
 *
 * Wire frame (bytes passed to HIDDevice.sendReport):
 *   [head, start, seqHi, seqLo, command, payloadLength, ...payload, crc8, 0xEE]
 *
 * GET uses BB 0B, SET uses AA 0A, and HID Report ID 7 is passed separately.
 */

export const GET_HEAD = 0xbb;
export const GET_START = 0x0b;
export const SET_HEAD = 0xaa;
export const SET_START = 0x0a;
export const STOP_BYTE = 0xee;

export type Direction = "get" | "set";

export interface ParsedReply {
  direction: "get" | "set" | "ack";
  command: number | null;
  seq: number | null;
  payload: Uint8Array;
  raw: Uint8Array;
  framing: "crc+stop" | "stop-only" | "unusual-tail" | "short-ack";
}

/** CRC-8/MAXIM ("Dallas"): poly 0x31 reflected, init 0, no final xor. */
export function crc8Maxim(bytes: ArrayLike<number>): number {
  let crc = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index] & 0xff;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0x8c : crc >>> 1;
    }
  }
  return crc & 0xff;
}

export function buildFrame(
  direction: Direction,
  command: number,
  payload: ArrayLike<number> = [],
  seq = 0,
): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(command) || command < 0 || command > 0xff) {
    throw new RangeError(`command must be a byte, received ${command}`);
  }
  if (payload.length > 0xff) {
    throw new RangeError(`payload is too large (${payload.length} bytes)`);
  }
  const sequence = seq & 0xffff;
  const body = [
    direction === "get" ? GET_HEAD : SET_HEAD,
    direction === "get" ? GET_START : SET_START,
    (sequence >>> 8) & 0xff,
    sequence & 0xff,
    command,
    payload.length,
  ];
  for (let index = 0; index < payload.length; index += 1) {
    body.push(payload[index] & 0xff);
  }
  return Uint8Array.from([...body, crc8Maxim(body), STOP_BYTE]);
}

/** Pad a frame to the HID output report payload length (63 bytes for TINY A). */
export function padReport(frame: Uint8Array, payloadLength = 63): Uint8Array<ArrayBuffer> {
  if (frame.length > payloadLength) {
    throw new RangeError(`frame is ${frame.length} bytes; report payload is ${payloadLength}`);
  }
  const output = new Uint8Array(payloadLength);
  output.set(frame);
  return output;
}

function asBytes(data: DataView | Uint8Array): Uint8Array {
  return data instanceof Uint8Array
    ? data
    : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

export function parseReply(data: DataView | Uint8Array): ParsedReply | null {
  const raw = asBytes(data);
  if (raw.length < 2) return null;

  // Some no-data commands (notably save on older firmware) answer with a
  // short notification rather than an AA/BB frame.
  if (raw[0] === 0x00 && raw[1] === STOP_BYTE) {
    return {
      direction: "ack",
      command: null,
      seq: null,
      payload: raw.slice(2),
      raw,
      framing: "short-ack",
    };
  }

  const isGet = raw[0] === GET_HEAD && raw[1] === GET_START;
  const isSet = raw[0] === SET_HEAD && raw[1] === SET_START;
  if (!isGet && !isSet) return null;
  if (raw.length < 6) return null;

  const payloadLength = raw[5];
  if (raw.length < 6 + payloadLength) return null;

  const payload = raw.slice(6, 6 + payloadLength);
  const crcIndex = 6 + payloadLength;
  const trailerIndex = 7 + payloadLength;
  const crcOk =
    crcIndex < raw.length && raw[crcIndex] === crc8Maxim(raw.subarray(0, crcIndex));
  const stopOk = trailerIndex < raw.length && raw[trailerIndex] === STOP_BYTE;
  const framing: ParsedReply["framing"] = crcOk && stopOk
    ? "crc+stop"
    : raw[crcIndex] === STOP_BYTE
      ? "stop-only"
      : "unusual-tail";

  return {
    direction: isGet ? "get" : "set",
    command: raw[4],
    seq: (raw[2] << 8) | raw[3],
    payload,
    raw,
    framing,
  };
}

export function toHex(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(" ");
}
