import { describe, expect, it } from "vitest";
import {
  buildFrame,
  crc8Maxim,
  padReport,
  parseReply,
  toHex,
} from "./protocol";

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function view(bytes: number[]): DataView {
  const data = Uint8Array.from(bytes);
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

describe("CRC-8/MAXIM", () => {
  it("matches the standard check value", () => {
    expect(crc8Maxim(Array.from(new TextEncoder().encode("123456789")))).toBe(0xa1);
  });
});

describe("frame builder", () => {
  it("builds the known PEQ count GET frame", () => {
    expect(hex(buildFrame("get", 0x18, [], 0))).toBe("bb0b0000180015ee");
  });

  it("builds the known firmware GET frame", () => {
    expect(hex(buildFrame("get", 0x0b, [], 0))).toBe("bb0b00000b00acee");
  });

  it("builds the band write example from the protocol research", () => {
    const payload = [0x02, 0x00, 0x1e, 0x03, 0xe8, 0x00, 0x46, 0x00];
    expect(hex(buildFrame("set", 0x15, payload, 3))).toBe(
      "aa0a0003150802001e03e80046005fee",
    );
  });

  it("builds the known save frame for a user slot", () => {
    // Older reverse-engineering captures used a zero placeholder in the CRC
    // position; the current client and this codec emit CRC-8/MAXIM (0xBF here).
    expect(hex(buildFrame("set", 0x19, [0x07], 0))).toBe("aa0a0000190107bfee");
  });

  it("pads the report to 63 data bytes", () => {
    const padded = padReport(buildFrame("get", 0x18, [], 0));
    expect(padded).toHaveLength(63);
    expect(padded[0]).toBe(0xbb);
    expect(padded[padded.length - 1]).toBe(0);
  });
});

describe("reply parser", () => {
  it("parses a normal GET reply with trailing padding", () => {
    const reply = parseReply(view([
      0xbb, 0x0b, 0x00, 0x00, 0x18, 0x01, 0x0a, 0x18, 0xee,
      0x00, 0x00, 0x00,
    ]));
    expect(reply?.direction).toBe("get");
    expect(reply?.command).toBe(0x18);
    expect(Array.from(reply?.payload ?? [])).toEqual([0x0a]);
    expect(reply?.framing).toBe("crc+stop");
  });

  it("accepts a firmware reply without a CRC", () => {
    const reply = parseReply(view([
      0xbb, 0x0b, 0x00, 0x03, 0x0b, 0x03, 0x01, 0x03, 0x00, 0xee,
    ]));
    expect(reply?.command).toBe(0x0b);
    expect(Array.from(reply?.payload ?? [])).toEqual([0x01, 0x03, 0x00]);
    expect(reply?.framing).toBe("stop-only");
  });

  it("accepts a write acknowledgement", () => {
    const reply = parseReply(view([0xaa, 0x0a, 0x00, 0x3b, 0x16, 0x01, 0x00, 0xbf, 0xee]));
    expect(reply?.direction).toBe("set");
    expect(reply?.command).toBe(0x16);
    expect(Array.from(reply?.payload ?? [])).toEqual([0x00]);
    expect(reply?.framing).toBe("crc+stop");
  });

  it("recognizes the short no-data acknowledgement", () => {
    const reply = parseReply(view([0x00, 0xee, 0x01, 0x02]));
    expect(reply?.direction).toBe("ack");
    expect(reply?.command).toBeNull();
    expect(Array.from(reply?.payload ?? [])).toEqual([0x01, 0x02]);
    expect(reply?.framing).toBe("short-ack");
  });

  it("recognizes a padded save acknowledgement", () => {
    const reply = parseReply(view([0x00, 0xee, 0x01, 0x46, ...Array(59).fill(0)]));
    expect(reply?.direction).toBe("ack");
    expect(reply?.framing).toBe("short-ack");
  });

  it("rejects unrelated reports", () => {
    expect(parseReply(view([0x03, 0x00]))).toBeNull();
    expect(parseReply(view([0xbb, 0x0b, 0x00, 0x00, 0x18, 0x05, 0x01]))).toBeNull();
  });
});

describe("hex formatter", () => {
  it("formats bytes for diagnostics", () => {
    expect(toHex([0, 15, 255])).toBe("00 0f ff");
  });
});
