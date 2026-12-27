# Plan: custom WebUI for SnowSky TINY A

## 1. Objective

Replace the FiiO-hosted control page at
<https://fiiocontrol.fiio.com/welcome> with a local/custom WebUI that can:

1. find and connect to the attached TINY A from a Mac,
2. read the current PEQ state (10 bands, active preset, global gain, firmware),
3. edit, apply, save, and reload PEQ presets, and
4. stay useful without the FiiO cloud UI while keeping the device's saved
   presets safe.

## 1.1 Current status (v0.1)

The project has moved past the planning stage. **Tiny Control v0.1** is in
[`web/`](../web/) and has been tested against the attached TINY A on macOS
Chrome:

- Vite 8 + TypeScript + React 19 static WebHID SPA.
- Typed protocol/controller modules and 27 passing unit tests.
- Read-only state read, PEQ curve, JSON export, and raw diagnostics.
- PEQ band editing in User 1–3 with Apply and device readback. Live verified
  with two consecutive band edits and a restore.
- Global gain write/readback. Live verified `−2.0 → −1.0 → −2.0 dB`.
- Hardware volume read/write with readback. Live verified `60 → 59 → 60`.
- UAC status read. UAC write is behind an experimental confirmation gate and
  has not been exercised.
- Flash save (`0x19`) verified with a physical replug, restored from backup, and
  enabled in the app for user presets after Apply.
- The device's working-copy context (reported as preset `10` after edits) is
  handled separately from the chosen user-preset edit target.

## 2. Detection result on this Mac

- macOS CoreAudio: `SNOWSKY TINY A`, manufacturer FIIO, USB, 2 channels,
  currently default output at 48 kHz.
- USB: vendor `0x2972` (10610), product `0x0147` (327), bcdDevice `0x0130`,
  serial `000000000000`.
- Interfaces: HID (interface 0), UAC2 Audio Control (interface 1), UAC2 Audio
  Streaming (interface 2).
- Control channel: **USB HID, Report ID 7** (63-byte input/output reports). The
  Mac's Bluetooth list does not contain the device, and the official web client
  contains no Web Bluetooth calls.
- Chrome 159 on this Mac successfully opened the device with WebHID and read
  live PEQ data. The official FiiO page also connected after the same chooser
  interaction.

Full live evidence: [`docs/live-validation.md`](live-validation.md).

## 3. Recommended architecture

### Use a static WebHID SPA

```
desktop Chrome/Edge (macOS)
  └─ static SPA on HTTPS or http://localhost
       ├─ WebHID transport (vendor 0x2972, report ID 7)
       ├─ frame codec + serialized request queue
       ├─ TINY A protocol module
       ├─ state store (snapshot, selected preset, dirty edits)
       └─ PEQ UI + curve + import/export + raw diagnostics
```

Why this fits:

- TINY A exposes its control surface via USB HID; the official site already uses
  WebHID, not Bluetooth.
- WebHID is supported by desktop Chrome and Edge from version 89. Safari and
  Firefox do not support it, and mobile Chrome does not support WebHID, so the
  UI should feature-detect `navigator.hid` and show a clear unsupported-browser
  message.
- No backend, account, BLE daemon, or native helper is required for the PEQ
  workflow. A static host is enough. If Safari/iOS support becomes a hard
  requirement later, the fallback is a local native USB-HID helper (hidapi /
  IOKit), not a BLE bridge.
- A native Electron/Tauri wrapper is optional if offline packaging or a custom
  window is later desired; it is not needed to reach the protocol.

Chosen for the first build: **Vite + TypeScript + React 19**. The protocol and
HID transport remain framework-independent TypeScript modules with unit tests.

## 4. Scope for the first useful version

### MVP foundation (implemented)

- Connect/disconnect through WebHID; show device identity and firmware.
- Read EQ count, active preset, global gain, all 10 bands, preset names.
- Show band controls as read-only until a user preset is selected.
- Show the predicted frequency-response curve.
- Export the current state as JSON; include a raw frame log.
- Detect disconnects and allow reconnecting.

### Write phase (partly implemented in v0.1)

- Serialize commands and wait for replies; never fire a burst of writes.
- [x] Write one band (`0x15`) and read it back before enabling multi-band edits.
- [x] Switch presets (`0x16`) with a settle/readback loop.
- [x] Hardware volume (`0x02`) with readback.
- [x] Write global gain (`0x17`) with readback.
- [x] Save (`0x19`) to user slots with the verified IDs (`160–162` on 1.3.0).
- [x] Persist after a physical replug test, then restore and verify all slots.
- Keep factory presets read-only.

### Out of scope for the first release

- Firmware updates and factory reset. The official page has an `SPV40V2`
  firmware path, but a wrong image or bad flash can brick the dongle. If this is
  added later, treat it as a separate, gated project with recovery testing.
- UAC switching as a normal, trustworthy control. The product page advertises
  it, but the current official web UI does not expose the UAC widget for TINY A
  and older hardware work found it Android-app-only. A read of `0x20` responds
  on this unit, but writes are unverified and could make the HID control path
  disappear. v0.1 includes the write only behind an explicit experimental
  confirmation; it was not exercised.
- LED/RGB control, channel balance, and mic controls until each has an
  independent write/readback/audible check.
- Cloud login, preset sharing, and FiiO account features.

## 5. Protocol module requirements

Implement these separately from the UI, with fixture tests:

1. **Frame builder**
   - GET: `0xBB 0x0B`, SET: `0xAA 0x0A`.
   - 16-bit host sequence (wrapping), command byte, one-byte length, payload.
   - CRC-8/MAXIM over header + sequence + command + length + payload.
   - Trailer `0xEE`; pad the report to 63 bytes when calling
     `HIDDevice.sendReport(7, data)`.
2. **Parser**
   - Accept both `BB 0B` data replies and `AA 0A` write acknowledgements.
   - Match on command, not sequence: live replies use the device's own counter.
   - Use the length byte to bound the payload; ignore stale bytes after the
     meaningful frame.
   - Treat CRC/trailer as advisory for replies. Some replies (firmware and
     preset-name reads) do not carry a valid standard tail.
   - Handle passive/unsolicited reports and delayed save notifications.
3. **Request queue**
   - One request in flight, with timeout and stale-message draining.
   - A write ACK is not the same as the value having changed; poll/read back
     until stable. In live testing a preset switch read back as the old value
     for seconds and only showed the requested value on a check several minutes
     later, so use a generous, user-visible settle state instead of assuming
     it applied after one read.
4. **Codecs**
   - Band: position, signed gain×10, frequency Hz, Q×100, filter type.
   - Filter types: 0 PEAK, 1 LOW_SHELF, 2 HIGH_SHELF, 3 BAND_PASS, 4 LOW_PASS,
     5 HIGH_PASS, 6 ALL_PASS.
   - TINY A/B UI ranges: gain −12.0…+12.0 dB, frequency 20…20000 Hz, Q
     0.25…8.0. Reject NaN/infinite/out-of-range values.
   - Global gain: signed 16-bit ×10.
   - Preset IDs: one or more bytes big-endian; verify exact mapping on firmware
     1.3.0 before save.
5. **Connection**
   - Request filter `{ vendorId: 0x2972 }` (or add product ID `0x0147` if only
     TINY A is targeted).
   - After selection, require input and output reports with report ID 7.
   - Open once; close on disconnect; avoid two tabs owning the same device.

## 6. Delivery phases

### Phase 0 — Transport and verification gate (mostly done)

- [x] Detect device on this Mac.
- [x] Prove USB HID / WebHID control path.
- [x] Read firmware, band count, active preset, global gain, bands, and names.
- [x] Capture raw frames and document response quirks.
- [x] Add automated fixture tests for the codec and parser.
- [x] Verify the user-preset IDs used for read/switch on firmware 1.3.0
      (`User 1–3` = `160–162`; User 3 is named `FH3`).
- [x] Verify save, readback, and persistence on a user slot.
- [x] Restore the tested slot from backup and verify all user slots after replug.
- [x] Test reconnect after page reload in Chrome.
- [ ] Test Edge and browser-restart permission persistence.

**Gate:** read-only operations are reliable, the preset mapping is documented,
and the save/replug gate has passed on firmware `1.3.0`.

### Phase 1 — Read-only custom dashboard (implemented)

- Structured device state view (not only a raw log).
- 10-band table, global gain, preset list, firmware, capability badges.
- Export JSON snapshot, raw diagnostics drawer.
- Unit tests for frame builder/parser/codecs.

### Phase 2 — Volatile editing (implemented, live-verified for band and gain writes)

- [x] Edit bands and global gain; Apply button; readback verification;
      dirty-state indicator.
- Preset switching with settle loop and explicit warning about unsaved changes.
- Keep the selected user preset as the edit target when the dongle reports the
  working-copy preset `10` after a write.
- Audio safety limits and reset/reload.

### Phase 3 — Persistent presets (save verified; import/export pending)

- [x] Save to user slots with the verified IDs.
- [x] Readback after save, physical replug test, backup restore, and final
      verification of all three slots.
- [x] Save button in the app, gated on Apply-first and a confirmation dialog.
- [ ] Delayed notification handling for save (none was observed in the
      verification pass; keep the command tolerant of it).
- Import/export custom preset files; optionally FiiO's PEQ XML format later.
- Custom preset naming only after live verification on this firmware.

### Phase 4 — Optional extras (volume + UAC read included in v0.1)

- [x] Volume (0–60) read/write.
- [x] UAC status read; write gated as experimental.
- [ ] Balance/mic/LED/UAC writes/factory reset, one at a time, each with
      capture, readback, and recovery tests.
- Firmware update only as a separate tool with recovery support.

### Phase 5 — Packaging

- Static hosting or one-command local server.
- Browser support messaging; clear privacy/security notes.
- Short user guide and troubleshooting section.

## 7. Risks and guardrails

| Risk | Guardrail |
|---|---|
| Unsaved EQ edits lost on preset switch | Track dirty state, warn before switch, offer Apply/Save/Export |
| Wrong user-slot ID on save | Verified on firmware 1.3.0; keep firmware/version gating and backups for other firmware |
| Factory preset writes silently discarded | Only enable writes in a verified user-preset context |
| Invalid Q/gain/frequency causing bad audio | Validate client-side; use tested biquad parameters |
| Stale/delayed replies | Length-bounded parsing, serialized queue, settle/readback loop |
| Device owned by another tab | Show explicit disconnect/reconnect; handle `sendReport` failures |
| WebHID is Chromium-only | Feature-detect; document desktop Chrome/Edge |
| Firmware/UI drift | Log raw frames, pin tested firmware, retest after FiiO site updates |
| Firmware/OTA damage | Keep out of MVP; separate recovery-focused project |

## 8. Immediate next steps

1. Decide whether to exercise the UAC write on this unit; if it is tested, use a
   recovery plan and expect a possible replug.
2. Add a “revert to saved preset” action so unsaved working-copy changes can be
   discarded without switching away and back.
3. Test Edge and browser-restart permission persistence.
4. Optional: PEQ XML import/export, preset naming, and further hardware
   capability verification.

## 9. References

- [Live validation](live-validation.md)
- [Protocol research](research/fiio-web-protocol.md)
- [TINY A device research](research/tinya-device.md)
- [Official FiiO Control Web](https://fiiocontrol.fiio.com/welcome)
- [WebHID specification](https://hid.spec.whatwg.org/)
- [Chrome WebHID guide](https://developer.chrome.com/docs/capabilities/hid)
- [Upstream TINY A reverse-engineering project](https://github.com/w0palphotos/snowsky-tiny-a-oss)
