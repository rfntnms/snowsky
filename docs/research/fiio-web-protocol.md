# FiiO Control web app ↔ SnowSky TINY A: transport and protocol research

**Research date:** 2026-12-27<br>
**Device:** FiiO/SnowSky TINY A (also called TINY B where it shares the same control path)<br>
**Goal:** determine what a local custom WebUI must implement to replace FiiO Control for TINY A, with special attention to whether BLE is involved.

**Evidence labels used below**

- **[WEB]** Directly verified in the currently served FiiO Control web client (static bundle inspection).
- **[HW]** Reported as tested on TINY A/B hardware by the maintainers of the open-source `snowsky-tiny-a-oss` project. This research pass did not have a TINY A attached and did not independently repeat those hardware tests.
- **[DOC]** Official FiiO product/support/firmware material.
- **[CONFLICT]** Sources disagree, or the value is unresolved and must be tested on the target firmware.
- **[REL]** Applies to a different FiiO device family, not TINY A.
- **[LIVE]** Observed during live validation on the reference TINY A unit
  (Chrome 159, macOS 27.2.1, TINY A `2972:0147`, Chrome WebHID, firmware 1.3.0)
  on 2026-12-27. Recorded in [docs/live-validation.md](../live-validation.md) [29].
  These are newer runtime observations than the static bundle and the older
  `snowsky-tiny-a-oss` hardware tests.

## 0. Bottom line

1. **TINY A is not a BLE device control target.** It is a USB-C DAC/amp dongle whose configuration channel is a vendor-defined USB HID interface. Independent hardware enumeration found USB ID `2972:0147` for TINY A and `2972:0148` for TINY B, a HID interface, and three UAC2 audio interfaces; the control app uses hidraw/WebHID report ID `7`. No BLE advertisement, GATT service, or characteristic has been documented for TINY A. [5][13][14]
2. **The current FiiO Control web client has no Web Bluetooth code path.** It uses `navigator.hid.requestDevice(...)` for USB/HID products and `navigator.serial.requestPort(...)` for serial products. This research scanned the entry bundle and all 56 JavaScript chunks it references: there were zero references to `navigator.bluetooth`, `getPrimaryService`, `startNotifications`, `writeValueWithResponse`, or `requestLEScan`. [1][2]
3. **macOS Chrome/Edge is viable, but via WebHID.** Chrome's own documentation says Web Bluetooth is supported on Mac (Chrome 56+; with some API limitations), and Chrome/Edge support WebHID from version 89. Safari and Firefox support neither WebHID nor Web Bluetooth in the current MDN compatibility data. For TINY A, use WebHID in desktop Chrome or Edge. This was **confirmed live** on the reference unit: Chrome 159 on macOS 27.2.1 connected to `2972:0147` and opened Report ID 7. [20][21][22][23][24][29]
4. **A static site is sufficient; no application backend or native noble/bleak bridge is required.** WebHID talks to the dongle from the page; a static file host is enough. Serve the site over HTTPS or loopback (`http://localhost`) and trigger the device chooser from a user gesture. A BLE bridge cannot substitute for a missing HID path because TINY A's control transport is not BLE. [20][21][25][26]
5. **The TINY HID protocol is compact and now well understood, but changed between builds.** The current client builds frames with a 16-bit sequence number and a CRC-8/MAXIM byte:
   `[0xAA|0xBB, 0x0A|0x0B, seq_hi, seq_lo, cmd, len, payload..., crc8, 0xEE]`.
   An explicit HID Report ID `7` precedes this frame on the wire. The main PEQ commands are `0x15` (band), `0x16` (preset), `0x17` (global gain), `0x18` (band count), `0x19` (save), `0x1A` (EQ switch), `0x1B` (reset), and `0x0B` (firmware version). [2][14]
6. **User-slot numbering is firmware-version-dependent, and the `1.3.0` save path is now verified.** Current web UI code labels the three user presets `160`, `161`, `162`. On live firmware `1.3.0`, the official Device page rendered three custom presets from those slots (two named decodes from `0xA0`/`0xA1`, plus a third custom label), strongly supporting `160–162` as the user slots there. The older open-source hardware notes for firmware `1.00` instead used commit-capable user-flash slots `7`, `8`, `9`. The active preset was `10` initially and `162` after navigation. The follow-up app pass showed that the original curve is stored in User 3 (`162`) and that `10` is the working-copy context after band writes; the app keeps the chosen user-preset edit target separate from the device-reported preset. `SAVE 0x19` with payload `a0` was confirmed to persist User 1 across a physical replug on `1.3.0`; the slot was restored from backup and all three user slots matched again after a second replug. [2][7][14][29][30]
7. **UAC status and switching work on live firmware 1.3.0, but switching re-enumerates the USB device.** `0x20` `UAC_VERSION` returned `01`. Writing `[0]` re-enumerated the dongle as PID `0x0146` (UAC 1.0, USB full speed), read back `00`, and kept the vendor HID interface available. Writing `[1]` over PID `0x0146` returned it to PID `0x0147` (UAC 2.0, USB high speed) and read back `01`. The app accepts both PIDs and requires confirmation and a reconnect. The official web UI still gates the UAC widget away from TINY A, and the official TINY FAQ describes Android control. Other firmware versions are untested. [2][3][5][6][13][14][29][31]
8. **Save timing and flash reload limits are now characterized for live 1.3.0.** `0x19` returned the short acknowledgement after `0.048 s`, and no unsolicited report appeared during a 25-second listen. Exact flash commit time cannot be observed without removing power. Applied RAM edits survived same-preset, cross-user, factory-preset, and `0x1B` probes; only a physical replug reloaded the saved preset. [29][31][32]
9. **Preset names use a verified `0x30` write path.** The official client sends the preset ID followed by UTF-8 bytes, limited to eight characters and ASCII word characters. On live `1.3.0`, `[0xA1]` plus `TEST_123` read back exactly and survived a physical replug without a `0x19` save. Stored legacy names can contain non-UTF-8 bytes, so display decoding must remain tolerant. [2][29][32]

## 1. Scope, evidence, and limitations

### 1.1 What was fetched

| Evidence | Details | Saved artifact |
|---|---|---|
| FiiO Control web app | `GET https://fiiocontrol.fiio.com/welcome` returned the SPA shell loading `index-HneT3M3m.js`; server `Last-Modified` was 2026-12-24. The main bundle was 2,413,834 bytes and referenced 56 further JS chunks. SHA-256 of the main bundle: `0c72eaeedbdaf13996626d3ce8b37e507509b2a8c3cdf1331e8ab6640c209de4`. | [main bundle](../../research-artifacts/fiio-control/index-HneT3M3m.js), [chunk directory](../../research-artifacts/fiio-control/js) |
| Official TINY material | Product page, TINY FAQs, and current firmware/version manifests from FiiO's servers. | [product page](../../research-artifacts/fiio-official/pages/tiny.html), [FAQ pages](../../research-artifacts/fiio-official/faq), [firmware](../../research-artifacts/fiio-official/firmware) |
| Hardware reverse engineering | `w0palphotos/snowsky-tiny-a-oss`, commit `d0a3e9593085f5381d2b0ae71c31cf8b8fca25fe`, README, `PROTOCOL.md`, `REVERSING.md`, per-feature verification logs, and source. | [upstream repository](https://github.com/w0palphotos/snowsky-tiny-a-oss/tree/d0a3e9593085f5381d2b0ae71c31cf8b8fca25fe) |
| Comparable FiiO BLE projects | BTA30 protocol notes, K13 R2R BLE code, and UTWS5 GAIA/RFCOMM protocol notes. | [BTA30](https://github.com/Hypfer/fiio-bta30-protocol), [K13](https://github.com/SmookeyDev/fiio-k13-control), [UTWS5](https://github.com/OMNIDROID2995/utws-control) |
| Browser compatibility | Chrome WebHID/Web Bluetooth documentation, MDN reference, MDN browser-compat-data JSON, WebHID standard, and MDN secure-context documentation. | [compat JSON](../../research-artifacts/browser-compat) |
| Live validation on the reference unit | Chrome 159, macOS 27.2.1, USB `2972:0147`, Chrome WebHID Report ID 7. Runtime reads, reply framing, async preset behavior, and unsupported commands. | [validation record](../live-validation.md) |

The older bundle URL cited by the reverse-engineering notes
(`https://fiiocontrol.fiio.com/static/js/index-Cv2NOJmJ.js`) now returns the
SPA's HTML fallback rather than JavaScript, so the older client could not be
diffed directly. The saved response is
[index-Cv2NOJmJ-old-url-response.html](../../research-artifacts/fiio-control/index-Cv2NOJmJ-old-url-response.html).

### 1.2 Limitations

- Static inspection proves what the **served web client** sends and expects; it does not prove every command works on every firmware. The initial static research had no TINY A attached. A later validation pass on a reference unit supplied live results [29]; those results are integrated below and are distinguished from both the static bundle and the older open-source hardware tests.
- Hardware-verified statements attributed to [13]/[14] come from the public
  open-source project's live tests and USB captures. They were not repeated
  independently in this research pass.
- This research found no official public protocol specification. Everything in this area is
  recovered from client bundles, firmware, captures, or third-party projects,
  so protocol drift across builds is a first-class risk.

### 1.3 Official TINY A facts that matter for the transport decision

- The product page describes TINY A as a direct-plug USB dongle with a 3.5 mm
  output and a Type-C charging port; TINY B adds a 4.4 mm output. The product is
  listed under **USB dongles**, and its supported hosts are
  Android/iOS/HarmonyOS/Windows/macOS/Linux. [5]
- FiiO advertises 10-band parametric EQ via the app or web interface, seven
  factory presets plus three user-customizable PEQ presets, and sharing/saving
  custom profiles. [5][7]
- The TINY FAQ says: "TINY A/B supports control via the FiiO Control App (only
  available on Android)." [6] This conflicts with the product page's explicit
  web-interface claims [5]. The currently served web bundle does contain TINY A
  code, so the FAQ's web omission is stale or an understatement, but it is a
  warning that TINY-specific documentation is inconsistent.

## 2. Browser and platform requirements

### 2.1 Web Bluetooth vs WebHID

| API | macOS Chrome | macOS Edge | Safari (macOS) | Firefox (macOS) | Chrome Android | Needed for TINY A? |
|---|---|---|---|---|---|---|
| Web Bluetooth | Supported subset; Chrome docs list Mac with Chrome 56. MDN marks the current desktop implementation partial (Linux not enabled by default). | Mirrors Chrome in MDN data. | Not supported. | Not supported. | Supported, but affects BLE peripherals only. | **No** |
| WebHID | Supported from Chrome 89. | Supported from Edge 89. | Not supported. | Not supported. | Not supported. | **Yes** |

Sources: Chrome's Web Bluetooth documentation [22], Chrome's WebHID
documentation [20], MDN's browser-compatibility data for
`Bluetooth` [24] and `HID` [23].

**Interpretation for this project:** desktop Chrome or Edge on macOS can control
TINY A through WebHID. Web Bluetooth working on macOS Chrome/Edge is true for
BLE devices, but irrelevant to TINY A because the dongle exposes no BLE GATT
control interface. MDN classifies WebHID as experimental/limited-availability,
and Chrome/Edge are the only mainstream desktop implementations, so browser
support is a deployment constraint, not something to design around with a BLE
fallback. [20][21][23]

This is no longer only a compatibility-table inference: on 2026-12-27 the
validation pass connected to a TINY A with Chrome 159 on macOS 27.2.1 using
Chrome WebHID, Report ID 7. The chooser showed device rows, but macOS
accessibility exposed it as an empty table; clicking inside the table enabled
**Connect**. FiiO's official chooser behaved the same way and connected
successfully after that interaction. This appears to be a chooser/AX quirk, not
a WebHID transport failure. [29]

### 2.2 Runtime requirements and static hosting

- `navigator.hid.requestDevice()` requires a **secure context** and
  **transient user activation**; the browser shows a chooser and the user grants
  access to a specific HID device. [21][25]
- HTTPS and loopback addresses are secure contexts. MDN classifies HTTPS,
  `http://localhost`, and `file://` as potentially trustworthy in its overview,
  but a local HTTP server on loopback or an HTTPS static host is the predictable
  deployment choice. [26]
- After permission is granted, `navigator.hid.getDevices()` can enumerate
  previously granted devices without another chooser, and the page can listen
  for HID connect/disconnect events. [20][21]
- A **static SPA** can therefore do everything the TINY A PEQ workflow needs:
  no backend, no account, no native helper. The FiiO client's cloud calls are
  for services such as login, preset sharing, and firmware metadata; the
  device-control channel is local. The live macOS Chrome test reached the device
  through WebHID without a native bridge. [1][2][29]
- The third-party "FiiO Control Web local" project independently reaches the
  same architectural conclusion for offline use: it wraps the official assets
  in an Electron shell but describes its core transport as **WebHID / Web
  Serial**, not Bluetooth. [27]

## 3. Discovery, pairing, and connection

### 3.1 TINY A: USB HID discovery

| Item | Verified value | Evidence |
|---|---|---|
| USB vendor ID | `0x2972` (decimal 10610) | [2][14] |
| USB product ID | TINY A `0x0147`; TINY B `0x0148` | [14] |
| HID product string | Device reports `SNOWSKY TINY A` / `SNOWSKY TINY B`; Linux `HID_NAME` was observed as `FIIO SNOWSKY TINY A`, and the web client's matching is exact-or-substring, so the prefix is tolerated | [2][13][14][28] |
| HID interface | Interface 0, vendor usage page `0xFF01` | [14] |
| Vendor reports | Report ID `0x4B` (75) and `0x07` (7), each 63 data bytes; current TINY path uses `0x07` | [2][14] |
| Interrupt endpoints | `0x05` OUT, `0x86` IN, 64-byte reports | [14] |
| Audio interfaces | Interfaces 1–3 are UAC2 Audio Control/Streaming; leave them alone | [14] |

The current web client does not require a Bluetooth-style advertisement match.
Its HID chooser filter list contains `{vendorId: 10610}` for FiiO devices; TINY
A is covered by that vendor-wide entry. After the chooser returns, the client
picks the HID interface whose report collections contain both an input and an
output report matching the product's report ID (7 for TINY A/B). [2]

For a custom client, the practical filter is:

```js
const devices = await navigator.hid.requestDevice({
  filters: [{ vendorId: 0x2972 }],
});
```

Then inspect `collections`/`inputReports`/`outputReports` for report ID `7`, open
the chosen `HIDDevice`, and use `sendReport(7, data)` plus `inputreport` events.
Report ID `7` is selected statically in the current client for all products not
in its special-case report-ID map; TINY A/B fall through to `7`. [2][14]

**There is no advertising name prefix, service UUID, or BLE filter for TINY A.**

### 3.2 BLE landscape for other FiiO devices (reference only)

FiiO uses different control transports and framing across product families, so
nothing below should be copied into a TINY A implementation.

| Device family | Transport | Identifiers | Framing / notes | Source |
|---|---|---|---|---|
| FiiO BTA30 | BLE GATT (CSR GAIA-derived) | Service `00001100-d102-11e1-9b23-00025b00a5a5`; write/control `00001101-d102-11e1-9b23-00025b00a5a5`; notify/response `00001102-d102-11e1-9b23-00025b00a5a5`; data endpoint `1103` | 4-byte-or-longer requests with a 20-bit magic and 12-bit command; notifications carry a response magic, command, null byte, payload. | [16] |
| FiiO K13 R2R | BLE for source/LED/settings; USB HID separately for EQ | Service `00001100-04a5-1000-1000-40ed981a04a5`; write `00001101-04a5-1000-1000-40ed981a04a5`; notify `00001102-04a5-1000-1000-40ed981a04a5` | Packets: `[F1, 10, 00, LEN, CMD0, CMD1, CMD2, DATA..., FF]`; GET command first byte high nibble `0x0`, SET uses `| 0x10`. | [17][18] |
| FiiO UTWS5 | Bluetooth Classic SPP/RFCOMM, not BLE GATT | Standard SPP UUID `00001101-0000-1000-8000-00805F9B34FB`; RFCOMM channel 1 in captures | GAIA v3 over RFCOMM; starts with a GAIA API-version handshake; vendor `0x001D`. | [19] |

This variability is exactly why a BLE UUID found for a different FiiO model
should not be assumed to apply to TINY A.

## 4. TINY A HID wire protocol

### 4.1 Report-level transport

- Use HID **Report ID 7**. The browser passes the report ID separately to
  `sendReport(reportId, data)`; the data bytes in JavaScript do **not** include
  the report ID. On the wire the kernel sees the Report ID byte first. [2][14]
- The report carries up to 63 data bytes. The old hardware work notes that the
  actual frame is shorter and the HID stack zero-pads it; the current browser
  client also has a helper that pads the output report to the report's declared
  length. Padding the frame with zeros to 63 bytes is the safe implementation
  choice. [2][14]
- Incoming `inputreport` event data starts with the FiiO frame's `BB`/`AA`
  header, not the Report ID. The current client matches hex strings beginning
  `bb0b...`; this confirms the Report ID is not part of `event.data`. The live
  63-byte input reports on the reference unit likewise started at frame byte 0. [2][29]
- A frame's meaningful length is `8 + payloadLen` bytes including head, start,
  sequence, command, length, payload, CRC, and stop. Hardware notes report that
  some replies carry trailing junk after `0xEE`; parse by the length field and
  stop byte rather than by the full 63-byte report length. [28]

### 4.2 Frame format in the current web build

Offsets below are within the bytes passed to `sendReport(7, data)`, so the HID
Report ID is not counted. On the wire, prefix the entire sequence with `0x07`.

| Offset | Size | Field | Value |
|---|---|---|---|
| 0 | 1 | Direction / head | `0xAA` = set/write; `0xBB` = get/read |
| 1 | 1 | Start | `0x0A` for set; `0x0B` for get |
| 2 | 2 | Sequence | Big-endian 16-bit counter |
| 4 | 1 | Command | E.g. `0x15` = PEQ band |
| 5 | 1 | Payload length | `len` |
| 6 | `len` | Payload | Command-specific |
| `6+len` | 1 | CRC | CRC-8/MAXIM over bytes `0..5+len` |
| `7+len` | 1 | Stop | `0xEE` |

This is directly recoverable from the current bundle's frame builder: it creates
`[head, start, seq_hi, seq_lo, cmd, payload_len, ...payload]`, appends the CRC of
that array, then appends `0xEE`. The sequence generator is a module-level
16-bit counter starting at zero and wrapping after `0xFFFF`. [2]

**CRC algorithm.** The 256-entry lookup table in the current bundle is the
CRC-8/MAXIM ("Dallas") table: polynomial `0x31` (reflected `0x8C`), initial value
`0x00`, no final XOR, LSB-first. The table was verified against the standard
reflected implementation (for example, CRC-8/MAXIM of ASCII `123456789` is
`0xA1`). The CRC covers the direction/start bytes, both sequence bytes, command,
length, and payload. It does not cover `0xEE`. [2]

**Worked current-format frames.** Sequence numbers below are examples, not
fixed values. Each line is the data passed to `sendReport(7, ...)`; zero-pad to
63 bytes. The leading `07` shown in the second column is the on-wire Report ID.

| Operation | Full on-wire report bytes before zero-padding | Notes |
|---|---|---|
| Get firmware version, seq `0x0000` | `07 BB 0B 00 00 0B 00 AC EE` | CRC of `BB 0B 00 00 0B 00` is `0xAC` |
| Get EQ band count, seq `0x0001` | `07 BB 0B 00 01 18 00 BE EE` | CRC of `BB 0B 00 01 18 00` is `0xBE` |
| Set band 2 to +3.0 dB, 1000 Hz, Q 0.70, PEAK, seq `0x0003` | `07 AA 0A 00 03 15 08 02 00 1E 03 E8 00 46 00 5F EE` | Uses the payload codec below |

Each row shows the full bytes **on the wire**, including the leading Report ID `07`.
When calling `sendReport(7, data)`, omit that leading `07` and zero-pad `data` to
63 bytes.

The older open-source build used `00 00` for the sequence/checksum positions
(for example `BB 0B 00 00 15 01 02 00 EE`) and the device accepted such writes in
the maintainers' testing. The current official web client, however, emits the
real sequence and CRC-8/MAXIM shown above. A new implementation should match the
current client rather than the older zero-filled examples. [2][14]

### 4.3 Handshake, authentication, and initialization

- **No device authentication handshake is present in the TINY A web path.** The
  page opens the HID device and starts exchanging commands. The web account
  login available elsewhere in the SPA is not used to authenticate the local HID
  channel. [1][2][14]
- The independent security note likewise describes no auth or signing on the
  HID channel: anyone who can open the HID interface or obtain WebHID permission
  can reprogram the PEQ. [14]
- The current client's post-connect initialization for TINY A is effectively:
  open HID interface with Report ID 7, identify by product name, treat EQ switch
  as on, read EQ band count (`0x18`), read active preset (`0x16`), read all EQ
  bands (`0x15` for indices 0..count-1), and read global gain (`0x17`). The
  product's firmware version can be read with `0x0B`. Live firmware `1.3.0`
  returned `[01, 03, 00]` for that command; the older `1.00` hardware notes
  reported ASCII version bytes. The version value must therefore be interpreted
  by firmware/context, not assumed to be ASCII. [2][28][29]
- Older hardware notes additionally report a 20-second overall timeout for the
  ten-band fan-out and 2–3 second per-request timeouts. The current client
  serializes operations through a queue, uses roughly 2 seconds as a default
  report timeout, and uses much longer allowances for save/reset operations.
  Implementations should serialize commands and allow for stale queued reports.
  [2][14]

### 4.4 Responses, notifications, and checksum caveats

- A normal read reply starts with `BB 0B`, echoes the command at offset 4, and
  puts its payload at offset 6. A normal write acknowledgement starts with
  `AA 0A` and likewise carries sequence information and a trailing byte before
  `0xEE`. **Replies carry a device-side sequence, not an echo of the host
  sequence.** The older hardware examples used values such as `AC`, `AB`, `33`;
  the live target returned reply sequence `0x3f` for a host request with
  sequence `0`. Matching by header + command worked; matching by host sequence
  did not. [2][14][29]
- The current client's HID reader matches responses by header, direction, and
  command, e.g. a regex equivalent to `^bb0b[0-9a-f]{4}<cmd>`. Its generic
  response validator checks the `BB 0B` header and minimum length, not the CRC.
  Sequence and trailing checksum must therefore be treated as **opaque response
  fields**. [2]
- **Do not reject replies based on the CRC or trailer.** Live testing found that
  GET replies with payload length ≥2 generally carried the normal CRC + `0xEE`,
  but the `0x0B` firmware reply and `0x30` PEQ_NAME reply can omit the CRC
  and/or contain stale trailing bytes after the payload. The older published
  band/gain reply examples likewise did not all match CRC-8/MAXIM over the
  preceding bytes. Validate the header, direction, command, and length; treat
  the remainder as framing/padding rather than a mandatory integrity check.
  [14][29]
- **Preset changes are asynchronous.** A live `SET_PEQ_PRE` (`AA 0A`, command
  `0x16`, length 1, new preset id) returned an `AA 0A` acknowledgement with
  command `0x16`, length 1, payload `00`. An immediate `0x16` readback was stale
  (`0`); a later readback returned the new id. A client needs a bounded
  settle/retry loop (or the device's passive notification) rather than a single
  immediate GET. [29]
- Some no-data operations do not return an ordinary data frame. The
  hardware-verified notes report that save (`0x19`) can be acknowledged with a
  short `00 EE <counter> <seq>` notification, and that the device later emits an
  unsolicited ten-band broadcast (observed about 8.6 seconds later in that test).
  The browser's robust path for save is therefore to send the save command and
  then tolerate both short acknowledgements and an asynchronous state update.
  [14]
- The device also emits unsolicited preset-change notifications. The current
  web client installs passive handlers for such reports (for example to refresh
  the active preset/EQ when the preset is changed on the device). A custom
  client should parse passive `BB 0B ...` reports even when no request is
  pending. [2]

### 4.5 Command reference

All multi-byte integers described here are **big-endian**. `len` is at offset 5
and reply payload bytes begin at offset 6 unless noted.

| Cmd | Name in current client | Get payload / Set payload | Meaning and reply handling | TINY A status |
|---|---|---|---|---|
| `0x0B` | `FIRMWARE_VERSION` | Get: empty | Reply length is byte 5; firmware bytes are bytes 6..`6+len`. The client displays the byte array as dot-separated components. | [WEB] read path present. [LIVE] firmware `1.3.0` returned payload `[01 03 00]` (binary, not ASCII). [HW] older firmware `1.00` returned ASCII. Reply may omit CRC/trailer bytes. |
| `0x15` | `PEQ_PARAMS` | Get: `[bandIndex]`. Set: 8-byte band record below. | Read reply carries an 8-byte payload from offset 6: 6 band index, 7–8 signed gain×10, 9–10 freq, 11–12 Q×100, 13 filter type. Write has no read-style data reply. | [WEB][HW] Core PEQ path. |
| `0x16` | `PEQ_PRE` | Get: empty. Set: preset ID as minimal big-endian bytes. | Read reply payload is the current preset ID. | [WEB][HW] User-slot numbering appears firmware-version-dependent: `160–162` on live `1.3.0`; `7–9` in older `1.00` notes. [LIVE] Set is acknowledged with `AA 0A`, cmd `0x16`, len 1, payload `00`; the active preset changes asynchronously, so immediate GET can be stale. A switch to `10` from `0` read `0` at first but eventually read `10` several minutes later. |
| `0x17` | `GLOBAL_GAIN` | Get: empty. Set: signed 16-bit gain×10. | Read reply bytes 6–7 are signed gain×10. TINY A/B range in current client is −12.0…+12.0 dB. | [WEB][HW] |
| `0x18` | `PEQ_COUNT` | Get: empty. A set form with payload `[1]` is described as "apply" in older notes; the current client uses the command to read the count. | Read reply byte 6 is the band count; TINY A reports 10. | [WEB][HW] for read; count=10. |
| `0x19` | `PEQ_SAVE` | Set: `[presetId]` as selected by the client. | No ordinary data reply; short `00 EE ...` acknowledgement and delayed unsolicited update reported. | [WEB][HW][LIVE] Older `1.00` tests committed user slots `7`/`8`/`9`. On live `1.3.0`, `SAVE` with payload `a0` committed User 1; the change survived a physical replug, was restored from backup, and all three slots matched after a second replug. No unsolicited broadcast was seen during a 12-second listen. [29][30] |
| `0x1A` | `PEQ_SWITCH` | Get: empty. Set: one byte 0/1. | Read byte 6. | [HW] command worked in older hardware experiments, but the current client treats TINY A/B as always enabled and does not send it. [LIVE] timed out on live firmware `1.3.0`; treat as unsupported and do not expose an EQ-off switch in the MVP. |
| `0x1B` | `RESET_PRE` | Set: empty | Resets PEQ. | [WEB][HW] Documented as reset PEQ to flat. [LIVE] `SET 0x1B` returned a short acknowledgement but left the User 1 working copy unchanged in one probe. Do not rely on it as reset or reload. [29][32] |
| `0x30` | `PEQ_NAME` | Get: `[presetIndex]`. Set: preset index bytes followed by name bytes. | Read returns name bytes; current client removes trailing NULs. | [WEB] Current client enables custom-preset-name editing for TINY A/B (max 8 characters, stripped to word characters). [LIVE] Reading names returns the preset ID plus name bytes; legacy names can contain non-UTF-8 bytes. Writes verified for an 8-character ASCII name, with exact readback and persistence across replug. See section 4.13. [29][32] |
| `0x01` | `VOL_MAX` | Get: empty (generic). Set: `[max]` (60 or 120). | Read byte 6 if supported. | [WEB] Generic get/set command; [HW] reported write-only with 60 = 60 A and 120 = 120 B steps. [LIVE] timed out on firmware `1.3.0`; treat as unsupported. |
| `0x02` | `VOL_OUTPUT` | Get: empty. Set: `[0..60]`. | Read byte 6. | [WEB] Generic command; product page claims precise web volume control [5]. [HW] reported volume read/write working. [LIVE] read returned `0x3c` (60); live writes were not reported. Verify exact steps before exposing a slider. |
| `0x04` | `FILTER_MODE` | Get: empty. Set: `[mode]`. | Read byte 6. | [WEB] Generic; [HW] reported read acknowledgements without usable data on TINY A. [LIVE] timed out on firmware `1.3.0`; treat as unsupported. |
| `0x06` | `LED_LIGHT` | Not exercised as a get/set pair in this research | Reply parsing not established here. | [WEB] Enum exists. [LIVE] GET returned `01`; meaning and write behavior were not validated. |
| `0x07` | `VOL_BALANCE` | Get: empty. Set: two bytes. | Read bytes 6–7. Current encoder uses `[0, value]` for positive and `[value, 0]` for negative; hardware notes identify the wire layout as `[RIGHT, LEFT]` and concluded `[0,12]` is LEFT-dominant. | [WEB][HW] Exists and was tested, but sign semantics were easy to invert in hardware tests. [LIVE] read returned `00 00`. A listening test is needed for writes. |
| `0x08` | `VOL_OUTPUT_SWITCH` | Get: empty. Set: `[0/1]`. | Read byte 6. | [WEB] Generic. [LIVE] timed out on firmware `1.3.0`; treat as unsupported. |
| `0x12` | `MIC_SWITCH` | Get: empty. Set: `[0/1]`. | Read byte 6. | [WEB] Generic; [14] reports read/write verified. |
| `0x20` | `UAC_VERSION` | Get: empty (generic). Set: `[0/1]`. | Read byte 6; 0 = UAC 1.0, 1 = UAC 2.0 in the UI. | [WEB] command exists and the widget is product-gated away from TINY A in the current web UI. [LIVE] GET **returned `01`**. Writes `[0]` and `[1]` were verified on 1.3.0; the device re-enumerated between PID `0x0146` and `0x0147`, and the HID interface remained available in both modes. See section 4.12. |
| `0x21` | `RESET_TO_FACTORY` | Set: `[0]`. | Device reset. | [WEB] Destructive; omit from initial implementation. |
| `0x33` | `LED_CTRL` | Get: `[ledIndex]`. Set: `[index, brightness, R, G, B, mode]`. | Reply has a six-byte LED record. | [WEB] Generic; hardware tests accepted frames but saw no LED change on TINY A. Product page says the RGB indicator is turned off via the **Android app**, not web. Do not rely on this. |

Generic commands in the current client should not be interpreted as proof that
TINY A exposes them in its web UI. The client carries one large command set for
many products and chooses behavior by product name and optional product-specific
adapters. [2][3]

### 4.6 PEQ value codec

For `0x15` Set, the payload is:

| Payload byte | Value | Encoding |
|---|---|---|
| 0 | band index | `0..9` |
| 1–2 | gain | signed 16-bit big-endian, dB × 10 |
| 3–4 | frequency | unsigned 16-bit big-endian, Hz |
| 5–6 | Q | unsigned 16-bit big-endian, Q × 100 |
| 7 | filter type | enum below |

Example: band 2, gain +3.0 dB, frequency 1000 Hz, Q 0.70, filter PEAK gives
payload `02 00 1E 03 E8 00 46 00`. With sequence `0x0003` the complete
current-format data (before zero-padding) is
`AA 0A 00 03 15 08 02 00 1E 03 E8 00 46 00 5F EE`; the HID Report ID is `07`.
[2][14]

Filter types in the current bundle and the hardware notes:

| Value | Type |
|---|---|
| 0 | PEAK |
| 1 | LOW_SHELF |
| 2 | HIGH_SHELF |
| 3 | BAND_PASS |
| 4 | LOW_PASS |
| 5 | HIGH_PASS |
| 6 | ALL_PASS |

Current-client validation ranges for TINY A/B are gain `−12…+12 dB`, frequency
`20…20000 Hz`, and Q `0.25…8.0` (the hardware project's older notes accepted
Q `0.1…10` and warn that Q=0 leads to an invalid biquad/infinite coefficient).
Use the current client's tighter range unless a firmware test proves the wider
one is desirable. [2][14]

Related codecs:

- **Global gain (`0x17`)** uses the same signed 16-bit ×10 encoding.
- **Preset IDs (`0x16`, `0x19`)** are big-endian. The current `0x16` setter uses
  minimal-width encoding while `0x19` sends one byte; all TINY A
  factory/user/Close IDs in the current UI fit in one byte.
- **Band count (`0x18`)** is an unsigned single byte at reply offset 6.
- **PEQ name (`0x30`)** in the current client is prefixed by the preset index and
  contains a byte name (intended encoding unresolved); the UI strips non-word
  characters and limits TINY A/B names to 8 characters. Treat this as
  byte-oriented, not UTF-16. Live reads returned 8 garbled bytes for two slots.
  [2][29]

### 4.7 Preset IDs: the largest open protocol question

The current official web build's explicit TINY A preset options are: [2]

| UI label | Numeric value sent/compared |
|---|---:|
| Jazz | 0 |
| Pop | 1 |
| Rock | 2 |
| Dance | 3 |
| R&B | 4 |
| Classical | 5 |
| Hip-Hop | 6 |
| USER1 | 160 (`0xA0`) |
| USER2 | 161 (`0xA1`) |
| USER3 | 162 (`0xA2`) |
| Close EQ | 240 (`0xF0`) |

TINY B has the same list. The current client's `getEqPre` sends `0x16`, reads a
numeric value, and looks it up in this table; `setEqPre` writes the selected
table value; `save` (`0x19`) writes the selected table value. [2]

The open-source hardware notes instead report:

- Factory presets occupy slots `0–6`, plus Close at `0xF0`.
- Hardware tests wrote to TINY bands under slots `7`, `8`, `9`; only those user
  slots committed to flash, while writes under factory IDs were acknowledged but
  discarded.
- The project saved successfully with `0x19` carrying `7`, observed a delayed
  broadcast of the committed state, and verified persistence across replug.
  [14]
- A further hardware-verified constraint is that band writes are only accepted
  while a user slot (`7`/`8`/`9`) is the active preset context. In that project's
  tests, saving while a factory preset context was active wrote zeros into user
  slot 7. Selecting a verified user context before any band write or save is
  therefore mandatory. [28]

The **live target on firmware 1.3.0** produced a third, still-incomplete data
set:

- The first active-preset read (`0x16`) returned `10`, which is absent from the
  current bundle's static TINY A list above. Later, after using the official web
  UI and navigating, a read returned `162` (`0xA2`). During the later v0.1 app
  validation, the original curve was read back from **User 3 (`162`)**,
  and preset `10` appeared as the **working-copy context** after band writes.
  Selecting a normal user preset confirmed within about three seconds in the
  app pass; some unusual transitions around `10` were much slower. The v0.1
  app therefore tracks the selected user preset as the edit target separately
  from the device-reported active preset.
- The official page's Device view listed: Jazz, Pop, Rock, Dance, R&B, Classic,
  Hip-Pop, two custom labels containing control bytes, a third custom label, and
  Close EQ. It rendered three custom-preset buttons: the two names decoded from
  `0xA0`/`0xA1`, plus the third user slot at `162`.
- Reading `0x30` names for IDs `160` and `161` returned payloads of the form
  `[id, 8 name bytes]`; those names were the two garbled strings. The replies
  could omit CRC/trailer bytes. No name write was validated in that pass; a
  later pass is recorded in section 4.13. [29]

FiiO's FAQ confirms seven factory presets and three user-custom PEQ presets, but
does not publish the numeric slot IDs. [7]

**Conclusion:** this is now best explained as a **firmware-version-dependent
numbering scheme**. The evidence strongly indicates that firmware `1.3.0` uses
`160`/`161`/`162` for the three user slots: the static web table uses those IDs,
`0x30` requests for `0xA0`/`0xA1` return their names, and the official Device
page renders three custom buttons including one consistent with `162`. The
upstream hardware project, whose verification log records firmware `1.00`,
used `7`/`8`/`9` as the commit-capable user slots. Treating `160–162` and `7–9`
as interchangeable aliases is not supported. The initial value `10` is now best
understood as the device's working-copy context rather than a normal preset:
the original curve is stored in User 3 (`162`), and after a band write the
device can report `10` while the chosen user preset remains the edit/save
target. Persistent-save behavior on `1.3.0` has now been confirmed: `0x19` with
payload `a0` persisted a User 1 change across a physical replug, and the
restored slot plus the other two user slots matched the backup after a second
replug. The app enables Save for recognized user presets after Apply. See
section 4.11.

### 4.8 What "Close EQ" means

The current TINY A/B preset list includes a preset with value 240 labelled
"Close EQ". This is distinct from the `0x1A` EQ switch: the current client marks
TINY A/B as always-on and does not send `0x1A`, but still offers the Close
preset in the preset dropdown. It should be treated as a preset/bypass state,
not as a generic EQ disable switch. [2]

### 4.9 Live validation summary (reference unit, 2026-12-27)

The validation pass covered the core path on the reference unit using Chrome 159,
macOS 27.2.1, Chrome WebHID, and a TINY A enumerated as `2972:0147`. The full
observation log is [29]. Key findings:

- **Connection works:** WebHID opened Report ID 7. A 63-byte `inputreport` had
  frame byte 0 at `event.data[0]` (no Report ID in the payload).
- **Chooser UX quirk:** the chooser showed rows, but macOS accessibility exposed
  it as an empty table; clicking inside the table enabled Connect. FiiO's official
  chooser behaved the same way and connected successfully.
- **Firmware `0x0B`:** returned payload `[01 03 00]` for 1.3.0. This is not
  ASCII; the older `1.00` project notes reported ASCII.
- **Reply sequence:** replies carry a device-side incrementing sequence. A host
  request with sequence `0` received a reply with sequence `0x3f`. Match by
  header + command, not by host sequence.
- **Reply framing:** GET replies with payload length ≥2 had the normal CRC and
  stop byte, but `0x0B` firmware and `0x30` PEQ_NAME replies can omit the CRC
  and/or carry stale bytes after the payload. Do not reject them on CRC/trailer.
- **Preset selection is asynchronous:** `0x16` set returned an `AA 0A` ack with
  command `0x16`, len 1, payload `00`. Immediate readbacks can be stale for
  seconds; in this session a switch back to `10` read `0` initially and `10`
  several minutes later. Poll for the requested value with a generous timeout.
- **Preset mapping:** active preset read `10` initially and `162` after using the
  official UI. A later switch back to `10` did eventually take effect. The
  official Device page rendered three custom presets from the `160–162` range,
  with `0x30` names for `160`/`161` read successfully (though garbled). This
  supports `160–162` as the user slots on 1.3.0, versus `7–9` in the older 1.00
  notes. In the v0.1 app pass, User 3 (`162`) was confirmed to contain the
  original curve; preset `10` behaved as the working-copy context after band
  writes.
- **Reads that responded:** `0x02` volume output = `0x3c` (60), `0x07` balance =
  `00 00`, `0x20` UAC_VERSION = `01`, `0x06` LED_LIGHT = `01`.
- **Commands that timed out on 1.3.0:** `0x1A` EQ switch, `0x01` VOL_MAX, `0x08`
  output switch, `0x04` filter mode. Do not expose these as working features.
- **Not validated in the first live pass:** UAC write, persistent save (`0x19`),
  band writes, name writes, volume/balance writes, or mic commands. The first
  pass was primarily read-only except for the attempted preset switch.

### 4.10 v0.1 app validation (follow-up pass)

The production Vite app was validated against the same unit in Chrome 159:

- `SET_PEQ_PRE` to User 3 (`162`) was accepted and confirmed in under
  three seconds.
- `SET_PEQ_PARAMS 0x15` changed band 1 from `-3.6 dB` to `-2.6 dB`; readback
  matched. The device then reported active preset `10` (working copy).
- A second `0x15` write in that context changed the band from `-2.6 dB` to
  `-1.6 dB`; readback again matched. This demonstrates that band writes remain
  accepted after the device reports the working-copy preset `10`.
- Restoring band 1 to `-3.6 dB` was accepted and read back correctly. A final
  reload showed User 3 active again, with global gain `-2.0 dB` and the
  original band values in sync.
- `SET 0x17` changed global gain from `-2.0 dB` to `-1.0 dB`; readback matched.
  Restoring `-2.0 dB` and reading it back also matched.
- `SET 0x02` changed hardware volume from `60` to `59`; readback matched.
  Restoring `60` and reading it back also matched.
- UAC status (`0x20`) still read `01` (UAC 2.0). The app's UAC switch was not
  sent; its confirmation gate was verified to keep the action disabled until
  the risk checkbox is checked.
- No `0x19` save and no `0x20` UAC write were sent in the app pass. The final
  diagnostics log for the last page session showed only PEQ/gain writes
  (`TX SET 0x15` / `TX SET 0x17`), not `0x19` or `0x20`.

The app now treats the device's reported preset `10` as a working-copy signal
and keeps the chosen user preset (`editTargetId`) as the safer edit/save
context.

### 4.11 Save persistence and restore verification (native hidapi pass)

Chrome was closed and the same unit was exercised through
[`tools/tinya_save_verify.py`](../../tools/tinya_save_verify.py), a narrow
hidapi helper. All three user presets were backed up first to
[`backups/tiny-a-user-presets-2026-12-27.json`](../../backups/tiny-a-user-presets-2026-12-27.json),
including names, global gain, and all ten bands.

- **Test slot:** User 1 (`0xA0`), selected so the user's current User 3 curve
  stayed untouched.
- **Change:** band 1 gain `+3.7 → +3.8 dB` via `0x15`; immediate readback
  matched.
- **Save:** `AA 0A ... 19 01 A0 ...` was sent. The reply was the short
  acknowledgement `00 EE 01 EB ...`; no unsolicited broadcast appeared during a
  12-second listen.
- **Replug check:** after a physical unplug/replug, User 1 still read band 1 at
  `+3.8 dB`. Save persistence on firmware `1.3.0` is confirmed.
- **Restore:** User 1 was rewritten from the backup and saved. Some high-Q
  values read back `0.02` above the value written (for example `6.82 → 6.84`);
  writing the compensated value (`6.80`) produced the original readback
  (`6.82`). After compensation, the restore readback matched the backup.
- **Second replug check:** after another physical replug, User 1, User 2, and
  User 3 all matched the original backup. The device was left on User 3.

The high-Q rounding is a real firmware behavior. A strict `0.011` Q readback
tolerance would reject valid writes; the app uses `0.031`, and the restore
helper compensates writes until the readback matches.

### 4.12 App Save and UAC validation (follow-up pass)

The production app was tested again in Chrome after the v0.1 UI rework. A
fresh pre-test backup was taken because User 3's global gain was `−3.0 dB` in
the current device state. The older backup from the first pass recorded
`−2.0 dB` and was not used for this run.

- **App-driven Save:** User 1 (`TINC2,`) band 1 gain was changed from
  `+3.7 dB` to `+4.7 dB` with the app slider, applied, then saved with the
  **Save to flash** button and its confirmation dialog. The app showed
  `Save acknowledged for User 1 · TINC2,.`. After a physical replug, User 1
  still read `+4.7 dB`.
- **Restore:** User 1 was restored from the fresh backup with the native
  helper. After another physical replug, User 1, User 2, and User 3 all matched
  the fresh backup, including User 3's `−3.0 dB` global gain.
- **UAC 2.0 to 1.0:** `SET 0x20 [0]` caused an immediate read error and USB
  re-enumeration. The dongle returned as USB full-speed PID `0x0146`, UAC
  status read `00`, and the HID interface remained available. Firmware,
  volume, preset, and band reads worked over PID `0x0146`.
- **UAC 1.0 to 2.0:** `SET 0x20 [1]` over PID `0x0146` re-enumerated the
  dongle back to USB high-speed PID `0x0147`; UAC status read `01`.
- **App round trip:** Chrome disconnected the app during each switch. The
  app was updated to accept both product IDs; after the filter change, the
  reconnect chooser listed PID `0x0146`, the app showed UAC 1.0 as current,
  and the same sequence returned it to PID `0x0147` and UAC 2.0.
- **Final check:** firmware `1.3.0`, UAC byte `1`, volume `60`, active preset
  `162`, and all three user presets matched the fresh backup.

The native and browser logs are in [`backups/logs/`](../../backups/logs/),
covering files `08` through `18`; the fresh backup and expected app-save state
are in [`backups/`](../../backups/). This validates firmware `1.3.0` on the
reference unit only.

### 4.13 Save timing, naming, and reload probes

- **Save timing:** after a RAM-only User 1 band change, `SET 0x19` returned the
  short acknowledgement in `0.048 s`. No unsolicited report arrived during a
  25-second listen. The saved value was still present in RAM after switching
  away and back, but a later probe showed that switches do not reload flash.
  Exact flash commit time remains unobservable without removing power.
- **Name write:** User 2 was temporarily changed to `TEST_123`. The `0x30`
  payload was `a1 54 45 53 54 5f 31 32 33` (preset ID plus eight ASCII bytes).
  The device echoed the name, immediate readback matched, and the name survived
  a physical replug without a `0x19` save. The original raw name
  `a146554e98017c0000` was then restored exactly.
- **App rename:** the production app renamed User 2 from `FUN|` to `TINY_UI`
  through the new rename modal. A native read after Chrome closed returned
  `TINY_UI`. The original raw bytes were restored afterward.
- **Reload:** a RAM-only band change to `+3.9 dB` stayed in place after setting
  the same preset again, switching to User 2 and back, switching to factory
  preset `0` and back, and sending `SET 0x1B`. That command returned a short
  acknowledgement but did not reset the working copy. Only a replug reloaded
  the saved preset.

The fresh backup, name-test record, and logs `19` through `31` are under
[`backups/`](../../backups/). The app keeps Reload for draft edits and reads
the current RAM state; it does not offer a Revert to saved button.

## 5. Features and capability/version discovery

### 5.1 Features exposed by TINY A, by evidence strength

| Feature | Evidence and current status |
|---|---|
| 10-band PEQ read/write, filter type, gain, frequency, Q | [DOC][WEB][HW] Confirmed by product page, current web code, and hardware project. This is the core viable WebUI feature. |
| Seven factory presets + three user-customized presets | [DOC][HW][LIVE] Confirmed functionally by FiiO FAQ and hardware. User-slot numbering appears firmware-version-dependent: `160–162` on live `1.3.0`; `7–9` in older `1.00` notes (section 4.7). |
| Global preamp/gain | [WEB][HW][LIVE] Current web reads/writes `0x17`; hardware project verified ±12 dB behavior; v0.1 live pass verified `−2.0 → −1.0 → −2.0 dB` with readback. |
| Save PEQ to device | [WEB][HW][LIVE] Command `0x19` committed User 1 (`0xA0`) on live `1.3.0`; the change survived a physical replug and the restored state was verified after a second replug. The short acknowledgement arrived after `0.048 s`; no unsolicited report appeared within 25 seconds. Exact flash commit time remains unobservable without removing power. |
| Custom preset names | [WEB][LIVE] Enabled for TINY A/B in the current client (max 8 chars, ASCII word characters). Live writes of the preset ID plus an 8-character name read back exactly and survived a physical replug without `0x19`. Legacy stored names can contain invalid UTF-8, so display decoding is tolerant. [29][32] |
| Firmware version | [WEB][HW][LIVE] Read via `0x0B`. Live `1.3.0` returned payload `[01 03 00]`; older `1.00` hardware notes report ASCII version bytes. Current official files advertise 1.3.0 (A) and 1.4.0 (B) as of the research date. [10][11][12][28][29] |
| Volume control / max volume | [WEB][DOC][HW][LIVE] `0x02` live read returned 60; current client has `0x01`/`0x02`; product page advertises precise volume via web. `0x01` timed out on live `1.3.0` (unsupported); `0x02` write/readback was verified live (`60 → 59 → 60`). |
| UAC 1.0/2.0 switch | [WEB][LIVE] `0x20` live GET returned `01`. Writes `[0]` and `[1]` were verified on firmware `1.3.0`; the dongle re-enumerated between PID `0x0146` (UAC 1.0, USB full speed) and PID `0x0147` (UAC 2.0, USB high speed), and the HID interface remained available in both modes. The official web widget is still product-gated away from TINY A [2][3], and service docs disagree [5][6]; an older hardware build found it Android-only [13][14]. The app requires confirmation and a reconnect. [29][31] |
| DAC digital filter mode | [WEB] generic `0x04`; [LIVE] timed out on `1.3.0`; [HW] older notes report read acknowledgements without usable data. Treat as unsupported. |
| Channel balance | [WEB][HW][LIVE] generic `0x07`; live read returned `00 00`; hardware notes tested it but reported the wire layout/semantics as `[RIGHT, LEFT]`. Verify by listening before exposing writes. |
| In-line mic switch | [WEB][HW] generic `0x12`; hardware notes report read/write verified. Not part of the current TINY A-specific web capability set. |
| RGB indicator control | [DOC] Product page says the RGB sample-rate LEDs can be turned off via the Android app [5]; current web has generic `0x33` LED code but it is not reliable on TINY A in hardware tests [14]. Live `0x06` `LED_LIGHT` GET returned `01`, but its semantics are not established. Not a web-MVP feature. |
| EQ on/off switch | [WEB] Current client treats TINY A/B as always on (`0x1A` get returns 1 without query; set is skipped) [2]. Older hardware project reports `0x1A` worked; live `1.3.0` timed out. Treat as unsupported on current firmware and use the Close preset instead of assuming a switch. |
| Firmware update / factory reset | Current web contains OTA and reset code, including a TINY A/B `SPV40V2` family entry, and warns that an older or unmatched local image may make the device unusable [2][3]. The hardware notes show TINY A/B images differ in board/USB-descriptor bytes, so cross-flashing can break charging/dual-output routing [14]. The hardware project did not implement OTA. This is out of scope for the PEQ WebUI MVP. |

### 5.2 How capability and identity information is obtained

There is no general capability bitmap or feature-negotiation handshake in the
TINY A web path. In the current bundle:

- **Identity** comes from the HID device's `productName` string from the browser.
  The client maps names to an internal product enum by exact match or substring
  match; TINY A normalizes to `"SNOWSKY TINY A"` and TINY B to
  `"SNOWSKY TINY B"`. A product string like the observed
  `"FIIO SNOWSKY TINY A"` still matches. The internal numeric device types are
  `115` and `117`, used by the app for API/content selection, not read from the
  dongle as a capability query. [2][28]
- **Preset labels and IDs, gain ranges, Q range, filter types, EQ-switch
  behavior, and name-editing support** are static tables selected by product
  identity. TINY A/B have explicit entries. The Q range is `0.25…8` and gain
  range is `−12…+12 dB` for TINY A/B. [2]
- **Runtime values** are read from the device: band count with `0x18`, active
  preset with `0x16`, each band with `0x15`, global gain with `0x17`, and
  firmware version with `0x0B`. [2]
- The current client fetches the firmware bytes for display; this research did not find a
  TINY A capability branch keyed on firmware version in the inspected path.
  Product identity, not firmware parsing, decides the TINY A UI behavior. [2]

### 5.3 UAC and TINY A: a concrete example of product gating

The current bundle defines `UAC_VERSION = 0x20`, a get/set helper, and a UAC
selection widget. However:

1. The widget is rendered only when a product-gating function's result matches
   the widget's `readTiming`. That function returns `"repair"` for the KG13 and
   `"connection"` only for the JK13/TS13; TINY A/B are not in it. [2][3]
2. The store's `setUacVersionByCtrl`/`getUacVersionByCtrl` require an optional
   product adapter that implements those methods. The default TINY A HID path has
   no such adapter; its product switch falls through to generic raw-HID control.
   [2][3]
3. The TINY FAQ says FiiO Control for TINY A/B is Android-only. [6]
4. The hardware project, working from an earlier web build and live USB
   captures, concluded that UAC switching was Android-app-only at that time.
   [13][14]
5. **The live `1.3.0` device answered a read of `0x20` with `01` and accepted
   writes of `[0]` and `[1]`.** This proves that the opcode is implemented for
   reading and writing on TINY A, even though the official web UI does not
   surface the control. UAC 1.0 re-enumerated as PID `0x0146`; UAC 2.0 returned
   as PID `0x0147`. HID control remained available in both modes. [29][31]

The static and live evidence therefore separate two questions:

- **Reading UAC version:** implemented and verified live via `0x20`; a custom UI
  could show the status, but it should not assume the current official WebUI's
  product gating reflects firmware capability.
- **Changing UAC version:** verified on firmware `1.3.0` via `0x20`, but still
  re-enumerates the device and disconnects the app. On the reference unit the
  HID control channel remained available under both PIDs, which allowed UAC 2.0
  to be restored. The official web UI still hides the control for TINY A,
  service documents disagree, and older hardware notes warned that HID might
  disappear. Keep immediate confirmation and reconnect guidance, and keep the
  FiiO Android app documented as a recovery path. Other firmware versions
  remain untested. [2][3][5][6][14][28][29][31]

The custom WebHID app now has a tested UAC switch on firmware `1.3.0`; this does
not mean the official web UI exposes one for TINY A. A UAC control is reasonable
for tested firmware with explicit confirmation, reconnect guidance, both
product IDs accepted, and the Android app documented as recovery.

## 6. Blockers, risks, and unknowns

| Risk | Severity | Why | Mitigation |
|---|---|---|---|
| Building on BLE assumptions | High if unresolved | TINY A has no known BLE control interface; the official web client has no Web Bluetooth code. | Use WebHID Report ID 7. Do not allocate BLE development effort for TINY A. |
| Firmware-dependent preset numbering (`160–162` on 1.3.0; `7–9` on 1.00) | High | Wrong IDs could silently discard writes, overwrite a different slot, or make settings appear to revert. The live active value `10` showed that preset transitions can remain stale for a long time after the ACK. | Resolve save behavior in Phase 0 by capturing a known-good official save and reading back `0x16`; use `160–162` for 1.3.0 only after verifying commit, and never test arbitrary IDs without a backup. |
| Firmware / protocol drift | Medium–High | The current bundle and live `1.3.0` differ from older notes: `0x0B` is binary instead of ASCII, user slots appear to be `160–162` instead of `7–9`, `0x1A` timed out on 1.3.0 though older notes report it working, and replies now vary in CRC/trailer completeness. | Pin tested firmware versions, log raw frames, re-run compatibility tests after firmware changes, and feature-gate unverified commands. |
| Silent factory-preset writes / wrong save context | High | Hardware notes show writes to ROM presets can be acknowledged but discarded; saving while a factory preset context was active also wrote zeros into user slot 7 in that test. | Only write/save in a verified user slot context; always read back; verify persistence after close/reopen or replug. |
| `Q=0` or out-of-range biquad parameters | Medium | Hardware notes report Q=0 causes an invalid/infinite biquad coefficient and audible glitches; firmware accepts some invalid values. | Client-side validation: Q `0.25…8.0`, gain `±12 dB`, frequency `20…20000 Hz`; reject NaN/infinite. |
| Incorrect HID interface/report | Medium | The device exposes multiple HID report IDs; Report ID `0x4B` (75) is enumerated but not used in the current TINY path. | Filter by vendor, inspect collections, require input+output report ID 7, and log the selected interface. |
| Stale/queued notifications and asynchronous state changes | Medium | A preset set is acknowledged before the new preset is readable; immediate readback returned stale `0`. Saves may acknowledge with a short frame and later emit a full state broadcast. | Serialize all commands; drain old input reports; poll `0x16` with a bounded settle loop after switching presets; accept short `00 EE ...` ACKs; handle passive `BB 0B` updates; use long save timeouts. |
| Platform/browser availability | Medium | WebHID is Chromium-only (Chrome/Edge 89+); Safari/Firefox/mobile Chrome cannot run it. MDN labels it experimental/limited availability. | Document desktop Chrome/Edge requirement; feature-detect `navigator.hid`; show a clear unsupported-browser message. |
| Device contention with FiiO Control | Medium | Two tabs/apps cannot both own the HID control channel reliably. | Instruct users to close FiiO Control/other device tools; handle `open()`/send failures and disconnects gracefully. |
| macOS WebHID chooser accessibility quirk | Low | On the live target, macOS AX exposed the chooser as an empty table even though rows were visible; clicking inside the table enabled Connect. FiiO's chooser behaved the same way. | Tell users to click a device row; verify in Chrome and Edge. This is a chooser UX issue, not a transport blocker. |
| Reply CRC/trailer omitted on some commands | Medium | `0x0B` firmware and `0x30` PEQ_NAME replies can omit the CRC and/or include stale trailing bytes; a strict parser would discard valid data. | Validate header, direction, command, and payload length; parse through the payload and ignore missing/stale CRC/trailer bytes. |
| Unsupported commands may simply time out | Medium | Live `0x01`, `0x04`, `0x08`, and `0x1A` timed out on firmware `1.3.0`, while older notes report some of them working. | Probe each capability with a bounded timeout; cache the result for the session; hide unsupported controls. |
| UAC, LED, volume, balance, mic, name commands exposed incorrectly | Medium | Many generic commands appear in the bundle for other products; hardware evidence is incomplete or firmware-dependent. UAC read and write are now verified on `1.3.0`, but switching re-enumerates; LED/name results are partly garbled. | Ship only verified features; add extra commands one at a time with hardware readback and an audible/visible check. |
| Firmware OTA / factory reset | High | Incorrect firmware or a model mismatch can make the device unusable; A/B images differ in board/USB-descriptor bytes. Current web OTA code is separate from PEQ and involves SPV40V2-specific flashing. | Exclude from the WebUI MVP. If added later, make it a separate project with a verified recovery path and user confirmation. |
| Security boundary is only HID permission | Medium | No device auth/signing; any granted page or local process can rewrite PEQ. | Host only trusted code on a dedicated origin; strict CSP; no third-party scripts; request only vendor ID `0x2972`; do not log or embed personal data. |

The live test resolves two earlier unknowns: macOS desktop Chrome can use WebHID
with TINY A Report ID 7, and no BLE transport is involved. macOS Edge was not
run in the live pass; it shares the Chromium WebHID implementation, but should
still be checked in QA. [20][23][29]

### 6.1 Explicit unknowns / test checklist

- [x] **Save on 1.3.0:** `SAVE 0x19` with payload `0xA0` committed User 1 and survived a physical replug. User 1 was restored from backup; all three slots matched the backup after a second replug. The short ACK arrived after `0.048 s`; no delayed broadcast appeared within 25 seconds. Exact flash commit time remains unobservable without removing power. [2][14][29][30][32]
- [x] **Active preset 10:** Resolved enough for the app: it behaves as the working-copy context after edits, while the original curve lives in User 3 (`162`). Keep the edit target separate from the device-reported preset. Confirm any other edge cases in later firmware. [29]
- [x] **Name encoding:** `0x30` uses the preset ID plus UTF-8 name bytes. The official client strips to ASCII word characters and limits TINY A to eight characters. A live write of `TEST_123` read back exactly and survived a physical replug without `0x19`; the original invalid-UTF-8 bytes were restored exactly. [2][29][32]
- [ ] **Firmware version format:** live 1.3.0 returned `[01 03 00]`, while older notes reported ASCII. Verify how 1.4.0 and any fallback firmware encode `0x0B`, and decode accordingly rather than assuming ASCII. [2][28][29]
- [ ] **Command support matrix for 1.3.0:** `0x01`, `0x04`, `0x08`, and `0x1A` timed out live; `0x02`, `0x06`, `0x07`, and `0x20` returned data. `0x02` volume, `0x15` bands, `0x17` global gain, `0x19` save, `0x20` UAC, and `0x30` name writes are verified. `0x1B` acknowledged but left the working copy unchanged in one probe. Confirm write behavior for `0x07`, `0x12`, `0x21`, and `0x33` before exposing more controls. [29][31][32]
- [x] **UAC write:** Reading `0x20` returned `01`. Writing `0` re-enumerated the dongle as PID `0x0146` (UAC 1.0), and writing `1` over that HID interface returned it to PID `0x0147` (UAC 2.0). HID control survived both switches on `1.3.0`; the app now accepts both PIDs after reconnecting. Other firmware versions remain untested. [2][28][29][31]
- [ ] **CRC enforcement:** Does 1.3.0 enforce the request CRC/sequence, and would old-style zero-filled frames still work? Current web requests use real CRC/sequence; the live pass did not isolate enforcement. [2][14]
- [x] **Save timing on 1.3.0:** Short ACK after `0.048 s`; no unsolicited report within 25 seconds. Preset switching does not reload flash, and a replug is required to restore the saved preset. Exact flash commit time would need power-cycle instrumentation. [14][29][32]
- [ ] **Reply framing variability:** Exactly which commands may omit CRC/trailer bytes? Use a generic tolerant parser now; gather a per-command matrix later. [29]
- [ ] **macOS Edge and persistence:** Confirm Edge matches Chrome and test HID permission persistence across disconnect/reconnect and browser restart. [20][21]

## 7. Practical implementation plan for a local custom WebUI

### 7.1 Architecture decision

**Use a static WebHID SPA. No application backend or native BLE bridge is required for device control.**

```
Browser (desktop Chrome/Edge on macOS)
  └─ static SPA over HTTPS or http://localhost
       ├─ WebHID transport: vendorId 0x2972, Report ID 7
       │    ├─ frame builder/parser: AA/BB, seq, CRC-8/MAXIM, 0xEE
       │    └─ command queue + reply matcher + disconnect handling
       ├─ TinyA protocol codec: 0x15/0x16/0x17/0x18/0x19/0x0B...
       ├─ state store: device snapshot, selected preset, dirty edits
       └─ UI: PEQ bands/curve, preset picker, import/export, diagnostics
```

- Build with TypeScript/vanilla or a small framework; keep the HID/protocol
  modules independent of the UI so they can be tested with recorded frames.
- Persist only UI preferences and exported snapshots in `localStorage` by
  default. Do not imply cloud sync or FiiO account integration.
- Serve via HTTPS or loopback. A plain static host (e.g. GitHub Pages) or a
  one-command local server is enough. No WebSocket/BLE daemon is needed. [20][21][25][26]
- Provide a diagnostics panel with raw frame log, firmware bytes, device
  product name, selected report ID, and clear readback verification. This is
  essential while the slot/checksum questions are open.

Minimal frame builder (derived from the current bundle; the read path and frame
layout were validated live, but the full write matrix is still to be tested): [2][29]

```ts
type Direction = "get" | "set";
let seq = 0;

function crc8Maxim(bytes: number[]): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0x8c : crc >>> 1;
    }
  }
  return crc & 0xff;
}

function buildFrame(dir: Direction, cmd: number, payload: number[] = []): Uint8Array {
  const s = seq++ & 0xffff;
  const body = [
    dir === "get" ? 0xbb : 0xaa,
    dir === "get" ? 0x0b : 0x0a,
    s >> 8,
    s & 0xff,
    cmd,
    payload.length,
    ...payload,
  ];
  return Uint8Array.from([...body, crc8Maxim(body), 0xee]);
}

// HIDDevice.sendReport takes the report ID separately; zero-pad to 63 bytes.
const data = buildFrame("get", 0x0b);
const padded = new Uint8Array(63);
padded.set(data);
await device.sendReport(7, padded);
```

Receive path: read `event.reportId`, use `new Uint8Array(event.data.buffer,
event.data.byteOffset, event.data.byteLength)`, parse by the length field and
stop byte rather than by the zero-padded 63-byte report length, accept `BB 0B`
frames matching the expected command, and separately handle short `00 EE ...`
acknowledgements and passive updates. Do not rely on the response sequence or
require a CRC/trailer on every reply; live testing confirmed device-side reply
sequences and optional CRC/trailer bytes on some commands. [29]

### 7.2 Phased delivery

#### Phase 0: Transport and persistent-save gate

Status: transport/read/save gate complete. The live pass, v0.1 app pass, and
native save-verification pass confirmed Chrome WebHID on macOS 27.2.1, Report ID 7,
input framing, firmware 1.3.0's binary `0x0B` payload, device-side reply
sequencing, asynchronous `0x16` behavior, read support for
`0x02`/`0x07`/`0x20`/`0x06`, and timeouts for `0x01`/`0x04`/`0x08`/`0x1A`.
Remaining work:

1. **Complete the save/replug fixture:** the count (`0x18`), all ten bands
   (`0x15`), global gain (`0x17`), volume (`0x02`), and reconnect behavior have
   been read successfully. An Edge run and a browser-restart permission test are
   still desirable.
2. **1.3.0 user-slot save path:** resolved. `0xA0`/`0xA1`/`0xA2` are the user
   slots; `SET_PEQ_PRE` to User 3 (`0xA2`) and band writes in its working-copy
   context are verified. `SAVE 0x19` with payload `0xA0` committed User 1 and
   survived a physical replug; the original was restored and all three slots
   matched after a second replug. Only if testing an older `1.00` device should
   the `7/8/9` mapping be considered.
3. **Working-copy state `10`:** the v0.1 app pass showed that User 3 holds the
   original curve and that state `10` is the working-copy context after writes.
   Keep the chosen user preset as the edit/save target rather than treating `10`
   as a selectable preset; test any remaining firmware edge cases.
4. **Name/settle details:** the name format is resolved for `1.3.0`: preset ID
   plus up to eight ASCII word characters, with readback and replug persistence
   verified. Keep the tolerant display decoder for legacy names. Preset
   transitions still need a bounded readback loop.
5. **Recovery path:** keep an exported before-state, verify a full
   close/reopen and replug, and never write while a factory preset is the
   presumed context. [14][29]

**Exit gate:** passed on Chrome on the reference unit. The ten-band/gain read path
is stable, and a save to a verified 1.3.0 user slot survived a physical replug;
the restore was verified after a second replug. Persistent-save UI is enabled
for recognized user presets after Apply.

#### Phase 1: Read-only static WebUI

- Connect/disconnect flow using WebHID; clear browser requirement messaging.
- Show device identity, firmware bytes, active preset, ten bands, global gain.
- Plot the PEQ frequency-response curve using the same biquad math as the
  official client (a useful UI feature, but not required for device control).
- Allow exporting a JSON snapshot and copying raw diagnostics. No device writes.
- Add unit tests for frame/CRC encoding, band codec boundaries, and read-reply
  parsing using Phase 0 fixtures.

**Exit gate:** a new user can see and export their current TINY A PEQ state
without opening FiiO Control; no write path exists in the build.

#### Phase 2: Volatile PEQ editing and verification

- Select only a user-custom preset (not a factory preset), using the Phase 0
  verified ID (likely `0xA0`/`0xA1`/`0xA2` on 1.3.0).
- After a preset switch, poll `0x16` until the new id settles (or consume the
  device notification). Do not edit immediately after the `0x16` ack. [29]
- Clone the current state into the user preset if needed using the official
  workflow first; validate by readback before editing.
- Write one band with `0x15`, immediately read it back, and compare. Then enable
  multi-band editing with a serialized queue, debounce, and explicit "Apply"
  rather than sending a command on every slider pixel.
- Validate gain/frequency/Q/type client-side. Keep Q≥0.25 and avoid NaN.
- Provide Reload that reads the current RAM state, and label that applied RAM changes need a replug to discard. `0x1B` acknowledged but did not reset the working copy in the live probe; do not rely on it for reset or reload. Do not hide failures.

**Exit gate:** edits are reflected in live `0x15` readbacks and audible output.
Draft edits are reversible via Reload; applied RAM edits require a replug.
Unsaved RAM state does not persist across power cycles, so failed saves remain
visible rather than silently assumed.

#### Phase 3: Persistent save and preset management

- [x] Implement `0x19` with the verified user-slot ID (`0xA0`–`0xA2` on 1.3.0,
      not `7`–`9`). Accept a short `00 EE ...` acknowledgement and tolerate a
      delayed state broadcast if present. The short ACK arrived after `0.048 s`,
      and no delayed broadcast was observed during a 25-second listen.
- [x] After save, replug the device and verify the user preset state. This passed
      for User 1; the restore and all-three-slot verification passed after a
      second replug.
- [x] Editing user-preset names is enabled for the verified `0x30` payload:
  preset ID plus up to eight ASCII word characters. Readback and replug
  persistence passed. [29][32]
- [x] Import/export uses a documented JSON schema version `1`; import changes
  only the draft. FiiO's proprietary PEQ XML/sharing format is optional and not
  required for device control.
- Keep factory presets read-only in the UI.

**Exit gate:** passed. Save survived a physical replug, restore-from-backup
worked, and all three slots matched after the restore replug. The app enables
Save only for recognized user presets after Apply.

#### Phase 4: Optional hardware features, one at a time

Only after Phase 3 is solid, evaluate:

- Volume / max volume (`0x02`/`0x01`), channel balance (`0x07`), mic switch
  (`0x12`), DAC filter (`0x04`), LED (`0x33`), UAC (`0x20`), custom names
  (`0x30`), factory reset (`0x21`), and any OTA path.

Each needs its own capture, readback, audible/visible check, and rollback story.
Current evidence suggests several are unsupported or firmware-dependent on TINY
A. UAC read and write work on `1.3.0` (`0x20`; PIDs `0x0146` and `0x0147`) but
switching re-enumerates the dongle and disconnects the app. Firmware OTA remains
out of scope. Do not include other commands merely because a generic command
exists in the FiiO bundle. [2][5][6][14][29][31]

#### Phase 5: Packaging and QA

- Publish as a static SPA over HTTPS (or document a loopback server). No
  Electron/native wrapper is required for Chrome/Edge.
- Test matrix: macOS Chrome, macOS Edge, Linux Chrome, Windows Chrome; confirm
  unsupported-browser messaging in Safari/Firefox/mobile Chrome.
- Test TINY A with firmware `1.3.0` and TINY B with `1.4.0` where available;
  re-test when FiiO changes the web bundle or firmware manifests. [10][11][12]
- Keep an "export before save" backup path and a recovery/reset path visible.
- Do not use a BLE bridge. If Safari/iOS support becomes mandatory later, the
  fallback would be a local native helper that opens USB HID (for example with
  hidapi/IOKit) and exposes it to the browser; `noble`/`bleak` would not help
  because there is no BLE control link on TINY A. If a future target is a
  BLE-capable FiiO model, Web Bluetooth in desktop Chrome/Edge is generally
  available, and a local BLE bridge would only be needed for browsers without
  Web Bluetooth or for background/automation requirements. [22][23][24]

### 7.3 Static site vs local BLE bridge: decision

| Option | Needed for TINY A? | Reason |
|---|---|---|
| Static HTTPS/localhost site with WebHID | **Yes, sufficient** | Direct USB HID control in the browser; no backend needed. |
| Local HTTP bridge to a native USB HID helper | No, unless Safari/iOS must be supported | The browser cannot access HID on those platforms; a helper would need a USB HID stack, not BLE. |
| noble/bleak BLE bridge | **No** | TINY A exposes no BLE GATT control channel. |
| Electron/local desktop wrapper | Optional | Useful for offline assets/auto-permissions, but not required for protocol access. |

## 8. Sources

All external URLs were retrieved on 2026-12-27 unless noted. Source 29 is the
project live-validation record, not a web URL.

1. FiiO Control web app entry page: <https://fiiocontrol.fiio.com/welcome>
2. Current FiiO Control main bundle (SHA-256 `0c72eaeedbdaf13996626d3ce8b37e507509b2a8c3cdf1331e8ab6640c209de4`), and its 56 lazy chunks under `/static/js/`: <https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js>. The chunk with TINY/device-maintenance and UAC code is <https://fiiocontrol.fiio.com/static/js/device-reset-to-factory-BYdFNCKr.js>.
3. Current device-maintenance chunk: <https://fiiocontrol.fiio.com/static/js/device-reset-to-factory-BYdFNCKr.js>
4. FiiO Control compatibility/content listing embedded in the current client (`about` and related chunks): <https://fiiocontrol.fiio.com/static/js/about-BUsZuaO6.js>
5. FiiO official TINY product page: <https://www.fiio.com/tiny>
6. FiiO FAQ: "How to use FiiO Control on TINY A/B?": <https://www.fiio.com/newsinfo/1097134.html>
7. FiiO FAQ: "How to customize the PEQ function on TINY A/B?": <https://www.fiio.com/newsinfo/1097140.html>
8. FiiO FAQ: "How to adjust the volume on TINY A/B": <https://www.fiio.com/newsinfo/1097147.html>
9. FiiO FAQ: "TINY A/B quick start guide and driver download": <https://www.fiio.com/newsinfo/1097133.html>
10. Official TINY A firmware: <https://fiio-bluetooth.fiio.net/TINY/TINYA.bin> (126,152 bytes; SHA-256 `43c26d01d011b8cb6f48ec41dcbf5a6dc4ab13e60f573c9ca614f99ea0339285`; version manifest <https://fiio-bluetooth.fiio.net/TINY/versionA.txt> reported `1.3.0`)
11. Official TINY B firmware: <https://fiio-bluetooth.fiio.net/TINY/TINYB.bin> (126,224 bytes; SHA-256 `fe3d0f60d55ed814daca319e772e65679f81516cf3483a653a1f5c063e98cdad`; version manifest <https://fiio-bluetooth.fiio.net/TINY/versionB.txt> reported `1.4.0`)
12. Official firmware version manifests: <https://fiio-bluetooth.fiio.net/TINY/versionA.txt> and <https://fiio-bluetooth.fiio.net/TINY/versionB.txt>
13. `w0palphotos/snowsky-tiny-a-oss` README (hardware summary, verified features, UAC/LED caveats): <https://github.com/w0palphotos/snowsky-tiny-a-oss>
14. `snowsky-tiny-a-oss` `PROTOCOL.md` (frame grammar, command table, payload codecs, preset/save behavior, checksum/notification observations): <https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md>
15. `snowsky-tiny-a-oss` `REVERSING.md` (how the bundle and hardware captures were analyzed): <https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/REVERSING.md>
16. Hypfer, "FiiO BTA30 BLE protocol": <https://github.com/Hypfer/fiio-bta30-protocol>
17. SmookeyDev, "FiiO K13 R2R Control" README: <https://github.com/SmookeyDev/fiio-k13-control>
18. SmookeyDev, K13 BLE protocol implementation: <https://github.com/SmookeyDev/fiio-k13-control/blob/main/src-tauri/src/ble_protocol.rs>
19. OMNIDROID2995, "FiiO UTWS5: observed control protocol (GAIA v3)": <https://github.com/OMNIDROID2995/utws-control/blob/main/docs/PROTOCOL.md>
20. Chrome for Developers, "Connect to uncommon HID devices" (WebHID): <https://developer.chrome.com/docs/capabilities/hid>
21. MDN, "HID: requestDevice() method": <https://developer.mozilla.org/en-US/docs/Web/API/HID/requestDevice>
22. Chrome for Developers, "Communicating with Bluetooth devices over JavaScript" (platform availability, secure context, user gesture): <https://developer.chrome.com/docs/capabilities/bluetooth>
23. MDN browser-compatibility-data, `api/HID.json`: <https://github.com/mdn/browser-compat-data/blob/main/api/HID.json>
24. MDN browser-compatibility-data, `api/Bluetooth.json`: <https://github.com/mdn/browser-compat-data/blob/main/api/Bluetooth.json>
25. WHATWG, "WebHID" living standard: <https://hid.spec.whatwg.org/>
26. MDN, "Secure contexts": <https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts>
27. MrXXXie, "FIIO Control Web local" (independent local wrapper describing WebHID/Web Serial transport): <https://github.com/MrXXXie/fiio-control-web-local>
28. `snowsky-tiny-a-oss` per-feature hardware verification logs (`save-flash.md`, `peq-bands.md`, `eq-switch.md`, `uac-led-mic.md`, `firmware-version.md`, `mic-capture-interface.md`, `hid-topology.md`): <https://github.com/w0palphotos/snowsky-tiny-a-oss/tree/main/docs/verify>
29. Live validation record, reference TINY A unit, 2026-12-27 (Chrome 159, macOS 27.2.1, TINY A `2972:0147`, Chrome WebHID): [docs/live-validation.md](../live-validation.md) and raw observation log [live-validation-2026-12-27.md](../../research-artifacts/live-validation-2026-12-27.md)
30. Save-verification pass, 2026-12-27: [native helper](../../tools/tinya_save_verify.py), [pre-test backup of User 1–3](../../backups/tiny-a-user-presets-2026-12-27.json), and [logs](../../backups/logs/) covering the test save, first replug, restore, and second replug.
31. App-driven Save and UAC validation pass, 2026-12-27: [fresh pre-test backup](../../backups/tiny-a-user-presets-2026-12-27-pre-app-save.json), [expected app-save state](../../backups/tiny-a-app-save-test-state.json), and [logs 08–18](../../backups/logs/) covering the app save, restore, UAC 1.0 switch, return to UAC 2.0, and the app round trip.
32. Save timing, preset-name, and reload probes, 2026-12-27: [pre-timing backup](../../backups/tiny-a-user-presets-2026-12-27-pre-timing.json), [name-test state](../../backups/tiny-a-name-test-state.json), and [logs 19–31](../../backups/logs/) covering save timing, name writes and restore, applied-RAM reload checks, and final verification.

### Provenance notes

- Raw site HTML, bundles, chunks, firmware files, compatibility JSON, and cloned
  repositories are preserved under `research-artifacts/` with the original
  response bytes.
- Current main bundle size: 2,413,834 bytes, SHA-256
  `0c72eaeedbdaf13996626d3ce8b37e507509b2a8c3cdf1331e8ab6640c209de4`.
  The fetched list contains 56 chunks; the main bundle and 56 chunks were
  searched for Web Bluetooth vs WebHID/Web Serial API strings.
- `index-Cv2NOJmJ.js` as named in the older project README currently returns an
  SPA fallback; the saved file records that response, not an older JS bundle.
