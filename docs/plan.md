# Architecture and roadmap

Tiny Control is a local WebHID control panel for the SNOWSKY TINY A. This document explains how the app is built, what has been verified, and where contributors can help.

For usage steps, see [docs/usage.md](usage.md). For raw evidence, see [docs/live-validation.md](live-validation.md) and [docs/research/](research/).

## 1. Goal

Replace the device-control part of FiiO Control Web with a local browser app that can:

1. Find and connect to the TINY A over WebHID.
2. Read firmware, preset names, the 10-band parametric EQ, global gain, hardware volume, and UAC mode.
3. Edit, apply, save, and reload PEQ presets.
4. Keep saved presets safe and make risky operations explicit.

Out of scope for this repository:

- Firmware updates and factory reset. A wrong image or a bad flash can make the dongle unusable.
- Cloud login, accounts, and preset sharing.
- Bluetooth. The TINY A exposes USB HID and USB Audio only.
- Unverified controls that exist only as generic commands in FiiO's web client.

## 2. Current status (v0.1)

The app lives in [`web/`](../web/). It is a static Vite 8 + TypeScript + React 19 single-page app.

Validated on the reference unit:

- Chrome WebHID connects to the TINY A using HID Report ID 7.
- Full state read: firmware `1.3.0`, 10 bands, preset names, global gain, hardware volume `60`, UAC mode `2.0`.
- PEQ band editing in User 1 to User 3, with Apply and readback. Two consecutive band edits and a restore were verified live.
- Global gain write and readback: `-2.0` to `-1.0` and back to `-2.0 dB`.
- Hardware volume write and readback: `60` to `59` and back to `60`.
- Flash save (`0x19`) to a verified user slot survived a physical replug. The original state was restored from backup and all three user slots matched after a second replug.
- UAC status read. The UAC write is behind an explicit confirmation gate and was not exercised.
- The device's working-copy context, reported as preset `10` after edits, is handled separately from the selected user-preset edit target.

The reference environment was macOS 27.2.1 (arm64) with Chrome 159. See the [validation record](live-validation.md) for the complete observations.

Not yet verified:

- Edge, Chrome on Linux or Windows, and HID permission persistence across browser restarts.
- TINY B and TINY A firmware versions other than `1.3.0`.
- UAC write, balance write, microphone switch write, LED write, and preset name writes.
- Exact save commit timing and delayed notifications on firmware `1.3.0`.

## 3. Architecture

```text
desktop Chrome or Edge
  |
  +-- static SPA on HTTPS or http://localhost
        |
        +-- WebHID transport (vendor 0x2972, report ID 7)
        |     +-- frame codec and CRC-8/MAXIM
        |     +-- serialized request queue and reply matcher
        |
        +-- TINY A protocol codec and response math
        |
        +-- state store: snapshot, selected preset, dirty edits
        |
        +-- React UI: PEQ editor, curve, volume, UAC, diagnostics
```

### Why a static WebHID app

- The TINY A control surface is USB HID. The official FiiO web client also uses WebHID, not Bluetooth.
- WebHID is available in desktop Chrome and Edge from version 89. Safari, Firefox, and mobile browsers do not support it.
- A static site is enough for the PEQ workflow. No backend, account, BLE daemon, or native helper is required.
- If Safari or iOS support becomes a requirement later, the fallback is a local native USB HID helper, not a Bluetooth bridge.

### Modules

| Path | Responsibility |
| --- | --- |
| [`web/src/lib/protocol.ts`](../web/src/lib/protocol.ts) | Frame builder, CRC-8/MAXIM, report padding, reply parser |
| [`web/src/lib/response.ts`](../web/src/lib/response.ts) | Biquad coefficients and predicted frequency-response math |
| [`web/src/lib/tinyA.ts`](../web/src/lib/tinyA.ts) | Device constants, commands, codecs, preset lists, validation ranges |
| [`web/src/lib/tinyAController.ts`](../web/src/lib/tinyAController.ts) | WebHID controller, command queue, readback checks, diagnostics log |
| [`web/src/hooks/useTinyDevice.ts`](../web/src/hooks/useTinyDevice.ts) | Device connection state, snapshot, draft state, and operations |
| [`web/src/components/`](../web/src/components) | PEQ editor, chart, volume, UAC, modals, diagnostics |
| [`web/src/App.tsx`](../web/src/App.tsx) | Screen composition and modal flow |

Keep protocol, codec, and response math independent of React so they can be tested with recorded frames.

## 4. Protocol requirements

These requirements guide changes to the protocol and controller modules. The detailed evidence is in [docs/research/fiio-web-protocol.md](research/fiio-web-protocol.md).

1. **Frame builder.** GET frames start `BB 0B`, SET frames start `AA 0A`, followed by a 16-bit host sequence, command byte, one-byte payload length, payload, CRC-8/MAXIM, and `0xEE`. Pad the report to 63 bytes for `sendReport(7, data)`.
2. **Reply parser.** Accept both `BB 0B` data replies and `AA 0A` write acknowledgements. Match on header and command, not the host sequence. Bound the payload with the length byte and ignore stale bytes after the frame. Treat CRC and trailer fields as advisory for replies because some commands omit them.
3. **Request queue.** Keep one request in flight with a timeout and stale-message draining. A write acknowledgement does not prove the value changed; read back until stable. Preset switches can take seconds.
4. **Codecs.** Band payload: index, signed gain x10, frequency in Hz, Q x100, filter type. Filter types: 0 Peak, 1 Low shelf, 2 High shelf, 3 Band pass, 4 Low pass, 5 High pass, 6 All pass. Accept gain -12 to +12 dB, frequency 20 to 20000 Hz, and Q 0.25 to 8.0. Reject NaN, infinite, and out-of-range values. Global gain is signed 16-bit x10.
5. **Connection.** Request `{ vendorId: 0x2972 }`, require input and output reports with report ID 7, open once, close on disconnect, and avoid two tabs owning the same device.

## 5. Roadmap

### Phase 0: Transport and verification gate (mostly complete)

- [x] Detect the device on macOS.
- [x] Prove the USB HID and WebHID control path.
- [x] Read firmware, band count, active preset, global gain, bands, and preset names.
- [x] Capture raw frames and document response quirks.
- [x] Add unit tests for the codec, parser, and response math.
- [x] Verify the user-preset IDs on firmware `1.3.0` (User 1 to User 3 are `160` to `162`).
- [x] Verify save, readback, and persistence on a user slot.
- [x] Restore the tested slot from backup and verify all user slots after a replug.
- [x] Test reconnect after a page reload in Chrome.
- [ ] Test Edge and browser-restart permission persistence.

### Phase 1: Read-only dashboard (complete)

- [x] Structured device state view.
- [x] 10-band table, global gain, preset list, firmware, and device status.
- [x] Export JSON snapshot and raw diagnostics log.
- [x] Unit tests for frame builder, parser, codecs, and response math.

### Phase 2: Volatile editing (complete for band and gain writes)

- [x] Edit bands and global gain, with Apply, readback verification, and dirty-state tracking.
- [x] Preset switching with a settle loop and a warning about unsaved changes.
- [x] Keep the selected user preset as the edit target when the dongle reports working-copy preset `10`.
- [x] Validate client-side audio ranges and keep factory presets read-only.

### Phase 3: Persistent presets (save verified; naming and import/export open)

- [x] Save to user slots with the verified IDs.
- [x] Readback after save, physical replug test, backup restore, and final verification of all three slots.
- [x] Save button gated on Apply-first and a confirmation dialog.
- [ ] Tolerate delayed save notifications if firmware emits them.
- [ ] Import and export preset files in a documented JSON format. FiiO PEQ XML is optional.
- [ ] Custom preset naming after the name encoding and write path are verified on hardware.

### Phase 4: Optional hardware controls (volume and UAC read complete)

- [x] Volume (0 to 60) read and write with readback.
- [x] UAC status read. The write is gated as experimental.
- [ ] Balance, microphone, LED, UAC write, and factory reset. Each needs a capture, readback, audible or visible check, and recovery path.
- [ ] Firmware update only as a separate tool with recovery support.

### Phase 5: Packaging and release (open)

- [ ] Static hosting guide or a documented one-command local build.
- [ ] Browser support messaging and a clear security note.
- [ ] Short user guide and troubleshooting section.
- [ ] Release checklist with supported firmware and browser combinations.

## 6. Open work

| Area | Task | Done when | Hardware needed |
| --- | --- | --- | --- |
| Hardware validation | Test TINY B (PID `0x0148`) and firmware `1.4.0`. Record which commands work and the user-slot IDs. | A validation record entry with OS, browser, firmware, commands, and results. | Yes |
| Hardware validation | Test other TINY A firmware versions, especially the user-slot mapping (`7` to `9` versus `160` to `162`). | Backup, controlled save, replug, restore, and a written result. | Yes |
| Browser QA | Test Edge, Chrome on Linux and Windows, and HID permission persistence across a browser restart. | Results added to the validation record; any bug filed with steps. | Yes |
| Protocol | Determine the preset name encoding for `0x30` and a safe sanitization rule. | Captured frames, documented encoding, readback tests, and no write path enabled until verified. | Yes |
| Protocol | Characterize save timing and delayed notifications on firmware `1.3.0`. | Timed observations and controller behavior that handles them. | Yes |
| Device feature | Add a "revert to saved preset" action for unsaved working-copy edits. | A UI action, controller support, tests, and a hardware check. | Yes |
| Device feature | Validate a UAC write with a documented recovery plan. | Recovery steps, explicit confirmation, and a validation record. This is advanced work. | Yes |
| Import and export | Add preset import and export in a documented JSON format. | Schema, validation, round-trip tests, and user guide updates. | No for parser tests |
| UI and accessibility | Audit keyboard use, focus states, mobile layout, contrast, and error states. | Issues fixed and checked in Chrome and Edge. | No |
| Testing | Add recorded frame fixtures and tests for parser edge cases. | Fixtures committed with tests that pass. | No |
| Documentation | Improve troubleshooting and platform notes from user reports. | Updates in `docs/usage.md` and `docs/live-validation.md`. | No |
| Packaging | Document static hosting and the release build. | Verified build steps and a hosting note in the docs. | No |
| Browser support | Verify the unsupported-browser message in Safari and Firefox. | Screenshots or notes added to the validation record. | No |

Tasks marked "No" under hardware are good first contributions. The UI, tests, and docs can be improved without a TINY A.

## 7. Risks and guardrails

| Risk | Guardrail |
| --- | --- |
| Unsaved EQ edits lost on preset switch | Track dirty state, warn before switch, and offer Apply, Save, or Export |
| Wrong user-slot ID on save | Verified on firmware `1.3.0`; keep firmware gating and backups for other firmware |
| Factory preset writes silently discarded | Only enable writes in a verified user-preset context |
| Invalid Q, gain, or frequency causing bad audio | Validate client-side and use tested biquad parameters |
| Stale or delayed replies | Length-bounded parsing, serialized queue, settle loop, and readback |
| Device owned by another tab | Show explicit disconnect and reconnect; handle send failures |
| WebHID is Chromium-only | Feature-detect and document desktop Chrome or Edge |
| Firmware or UI drift | Log raw frames, pin tested firmware, and retest after FiiO site updates |
| Firmware or OTA damage | Keep out of the app; treat as a separate recovery-focused project |

## 8. References

- [User guide](usage.md)
- [Contributing guide](../CONTRIBUTING.md)
- [Validation record](live-validation.md)
- [Protocol research](research/fiio-web-protocol.md)
- [TINY A device research](research/tinya-device.md)
- [Official FiiO Control Web](https://fiiocontrol.fiio.com/welcome)
- [WebHID specification](https://hid.spec.whatwg.org/)
- [Chrome WebHID guide](https://developer.chrome.com/docs/capabilities/hid)
- [Upstream TINY A reverse-engineering project](https://github.com/w0palphotos/snowsky-tiny-a-oss)
