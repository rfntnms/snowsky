# Validation record: TINY A on firmware 1.3.0

**Date:** 2026-12-27
**Reference environment:** macOS 27.2.1 (arm64), Chrome 159
**Device:** SNOWSKY TINY A, USB vendor `0x2972`, product `0x0147`, serial `000000000000`
**Firmware:** 1.3.0

This record documents what was observed on one TINY A unit during the v0.1 validation. It is evidence for the protocol notes in [docs/research/fiio-web-protocol.md](research/fiio-web-protocol.md), not a guarantee for other units or firmware versions. That research also draws on official FiiO pages and the upstream `snowsky-tiny-a-oss` hardware notes.

Results from other units, firmware versions, operating systems, and browsers are welcome. See [CONTRIBUTING.md](../CONTRIBUTING.md) for what to include in a report.

## Detection

- CoreAudio sees `SNOWSKY TINY A` (manufacturer FIIO), transport USB, 2 output channels, 48 kHz, and it was the default output device.
- `ioreg` sees the device as `SNOWSKY TINY A@00100000`, idVendor `10610` (`0x2972`), idProduct `327` (`0x0147`), bcdDevice `304` (`0x0130` / 1.30), serial `000000000000`.
- USB interfaces:
  - interface 0: HID class 3
  - interface 1: UAC2 Audio Control
  - interface 2: UAC2 Audio Streaming (alternate setting 1)
- IOHID classifies the top-level collection as Consumer Control (`usagePage 0x0C`, `usage 0x01`). Its report IDs are:
  - input: 7, 75, 3
  - output: 7, 75
- The FiiO web client uses Report ID 7 for TINY A, matching the live device.
- No TINY A appeared in the Mac's Bluetooth paired or known device list. The working control path is USB HID, not Bluetooth.

## WebHID connection

Chrome's WebHID chooser listed the device, but macOS accessibility exposed an empty `Compatible devices` table: the `Connect` button only became enabled after clicking inside the table. Once a row was selected, the device connected and Chrome received input reports normally. The official FiiO Control page behaved the same way and connected successfully after the same click.

The local page is [`prototype/index.html`](../prototype/index.html). It opened the device, and `HIDDevice` reported:

```text
name:        SNOWSKY TINY A
vendorId:    0x2972 (10610)
productId:   0x147 (327)
collections:
  usagePage 0xc, usage 0x1
    input  reportId=7, items=1
    input  reportId=75, items=1
    input  reportId=3, items=3
    output reportId=7, items=1
    output reportId=75, items=1
```

## Frames captured and parsed

Requests built as `[head, start, seq_hi, seq_lo, command, len, ...payload, crc8, 0xee]` and padded to 63 bytes in `sendReport(7, data)` were accepted. Examples:

| Operation | Request bytes before padding | Reply payload |
|---|---|---|
| Get EQ band count (`0x18`) | `bb 0b 00 00 18 00 15 ee` | `0a` (10 bands) |
| Get active preset (`0x16`) | `bb 0b 00 01 16 00 62 ee` | `0a` on first read |
| Get global gain (`0x17`) | `bb 0b 00 02 17 00 42 ee` | `ff ec` = -2.0 dB on first read |
| Get firmware (`0x0b`) | `bb 0b 00 03 0b 00 48 ee` | `01 03 00` (1.3.0-shaped) |
| Get band 0 (`0x15`, index 0) | `bb 0b 00 04 15 01 00 78 ee` | `00 ff dc 00 14 00 64 00` |

The band 0 payload decodes as position 0, gain -3.6 dB, 20 Hz, Q 1.00, PEAK.

## Protocol caveats confirmed live

- **Device sequence is its own counter.** Replies did not echo the host's sequence. For example, a host request with sequence 0 could be answered with sequence `0x6c`. The client matches on header and command.
- **Reports carry stale trailing bytes.** A 63-byte input report may contain a short frame followed by bytes from an earlier report. Parse using the length field at offset 5, not the full 63-byte report.
- **Not every reply has the same tail.** Standard two-byte-plus replies had `crc8 + 0xEE`. Firmware and PEQ-name replies did not have a valid CRC at the expected offset. Do not reject replies solely because CRC or trailer validation fails.
- **Writes acknowledge on `AA 0A`.** A `SET_PEQ_PRE` frame got an `AA 0A ... 16 01 00 ...` acknowledgement. The probe initially only parsed `BB 0B` replies and missed the ACK.
- **Preset changes are asynchronous.** An immediate `GET_PEQ_PRE` after the ACK can return a stale or transitional value. In this session a set to preset `10` read back as `0` for several seconds, then read back as `10` on a check about six minutes later. A bounded poll should wait for the requested value and allow at least tens of seconds rather than stopping on the first stable-looking read.
- **Not every generic command is supported.** On this unit the following read-only probes timed out: `0x1A` (EQ switch), `0x01` (VOL_MAX), `0x08` (volume output switch), and `0x04` (DAC filter mode). These were left out of the capability claims until verified:
  - `0x02` returned `3c` (volume output 60)
  - `0x07` returned `00 00` (balance)
  - `0x20` returned `01` (UAC version-shaped reply)
  - `0x06` returned `01` (LED light-shaped reply)

## User presets and names

On this firmware, a `GET PEQ_NAME` for id `0xa0` returned `a0 54 49 4e 43 32 2c 02 00` and id `0xa1` returned `a1 46 55 4e 98 01 7c 00 00`. After the preset id byte, those are the stored name bytes. They contain control and non-UTF-8 bytes, so the UI decoded them with replacement characters.

The official Device page rendered preset buttons for Jazz, Pop, Rock, Dance, R&B, Classic, Hip-Pop, the two custom names, a third custom name, and Close EQ. The web bundle's static TINY A preset list uses `160`, `161`, `162` for the three user presets and `240` for Close EQ. This unit therefore appears to use the `160`/`161`/`162` numbering for at least two user presets, while the upstream `snowsky-tiny-a-oss` notes from an earlier firmware describe user slots `7`/`8`/`9`. Treat the mapping as firmware-version-dependent and verify before any save implementation.

## Working-copy context and corrected device state

The first probe read active preset `10` with global gain `-2.0 dB`, band 1 at `-3.6 dB / 20 Hz / Q 1.00`, band 2 at `+2.0 dB`, and band 3 at `-0.6 dB`. After navigating the official UI and switching presets, a later read returned `162` (User 3) with the same values. The original curve was therefore stored in User 3; preset `10` is a working-copy context, not lost data.

The v0.1 app validation then produced the full working-copy sequence:

1. Selected User 3 (`162`) from the app's preset picker.
2. Changed band 1 from `-3.6 dB` to `-2.6 dB` and applied; readback matched.
3. The dongle then reported active preset `10` while the UI kept User 3 as the edit target and showed "Working copy: device reports preset 10."
4. A second write in that context (`-2.6` to `-1.6 dB`) was accepted and read back correctly. This confirmed that the working-copy context remains writable.
5. Restored band 1 to `-3.6 dB` and applied; readback matched. The final app reload reported active preset User 3 (`162`) again, global gain `-2.0 dB`, band 1 `-3.6 dB`, in sync.
6. Changed global gain from `-2.0 dB` to `-1.0 dB`, applied, and verified the readback. Restoring `-2.0 dB` and applying also matched.

The app keeps `editTargetId` separate from the device-reported active preset for this reason: treating preset `10` as a read-only factory context would incorrectly lock the editor after the first write.

No save command (`0x19`) and no UAC write (`0x20`) were sent during the app-only pass. The final device state after those app tests was:

- active preset: User 3 (`162`)
- global gain: -2.0 dB
- band 1: -3.6 dB, 20 Hz, Q 1.00, Peak
- other bands: original values restored and verified in sync
- hardware volume: 60 / 60
- UAC mode: 2.0

## v0.1 app checks that passed

- Chrome WebHID connection to Report ID 7 from the Vite production app.
- Full state read: firmware `1.3.0`, 10 bands, global gain, user names, volume `60`, UAC `2.0`.
- Automatic reconnect after the page reload via `navigator.hid.getDevices()`.
- PEQ band writes with readback, including a second write after the device switched its reported preset to the working-copy value `10`.
- Recovery of the original band value by applying `-3.6 dB` again.
- Global-gain write and readback: `-2.0` to `-1.0` and back to `-2.0 dB`.
- Volume write and readback: `60` to `59` and back to `60`.
- UAC confirmation gate: the confirm button remained disabled until the explicit risk checkbox was checked; the dialog was cancelled without sending a write.
- The app's diagnostics log for the final page session showed only PEQ band and global-gain writes (`TX SET 0x15` / `TX SET 0x17`), no `0x19` save and no `0x20` UAC write.

## Save persistence verification (native HID pass)

The save path was verified separately with the native hidapi helper [`tools/tinya_save_verify.py`](../tools/tinya_save_verify.py), after closing Chrome so that no WebHID page owned the device.

### Backup

All three user presets were dumped to [`backups/tiny-a-user-presets-2026-12-27.json`](../backups/tiny-a-user-presets-2026-12-27.json) before any save was attempted. The backup includes each preset's name, global gain, and all ten bands. Logs are in [`backups/logs/`](../backups/logs/).

### Test save

User 1 (`0xA0`) was chosen because User 3 was the active curve. Band 1 gain was changed from `+3.7 dB` to `+3.8 dB` with `0x15`; the immediate readback matched. `SAVE 0x19` was sent with payload `a0` and returned the short acknowledgement `00 EE 01 EB ...`. No unsolicited broadcast was seen during the following 12-second listen.

After a physical unplug and replug, the device reported firmware `1.3.0` and User 1 still had band 1 at `+3.8 dB`. Save verification passed.

### Restore and second replug

User 1 was restored from the backup. The dongle's high-Q readback can land up to about `0.02` above the value written; for example, writing Q `6.82` read back `6.84`, while writing `6.80` read back `6.82`. The restore helper compensated for this on five bands until the readback matched the backup exactly, then sent `SAVE 0x19` with payload `a0` (short acknowledgement `00 EE 02 77 ...`).

After the second physical unplug and replug, the verification helper checked all three slots. Active preset initially read `0`, but after selecting each slot:

- User 1 (`160`) matched the backup.
- User 2 (`161`) matched the backup.
- User 3 (`162`) matched the backup.

Restore verification passed. The helper then selected User 3 again, leaving the dongle on the original curve.

The app's Q comparison tolerance was raised to `0.031` to accept this hardware rounding, and a regression test was added.

## App-driven Save click-through

The v0.1 UI was tested from the production preview at `http://127.0.0.1:4173/` in Chrome after the UI rework. A fresh backup was taken first because the current device state differed from the earlier baseline (User 3 global gain was `−3.0 dB`): [`backups/tiny-a-user-presets-2026-12-27-pre-app-save.json`](../backups/tiny-a-user-presets-2026-12-27-pre-app-save.json) and [`backups/logs/08-app-save-pre-backup.log`](../backups/logs/08-app-save-pre-backup.log).

- Selected User 1 (`TINC2,`) and changed band 1 gain from `+3.7 dB` to `+4.7 dB` with the app slider.
- Clicked **Apply changes**, then **Save to flash**, and confirmed the dialog. The app reported "Save acknowledged for User 1 · TINC2,."
- After a physical replug, [`verify-test`](../backups/logs/09-app-save-verify-after-replug.log) reported the expected test state: User 1 band 1 at `+4.7 dB`, while the untouched presets remained on their earlier values.
- User 1 was restored with [`tools/tinya_save_verify.py`](../tools/tinya_save_verify.py) from the fresh backup ([log](../backups/logs/10-app-save-restore.log)), then the dongle was replugged. All three slots matched the fresh backup, including User 3 at `−3.0 dB` ([log](../backups/logs/11-app-save-restore-verify-after-replug.log)). The device was returned to User 3.

The expected post-replug state is stored in [`backups/tiny-a-app-save-test-state.json`](../backups/tiny-a-app-save-test-state.json).

## UAC switching verification

Native HID testing and the app round trip both covered UAC 2.0, UAC 1.0, and the return to UAC 2.0 on firmware `1.3.0`.

- Pre-write state: UAC 2.0, USB PID `0x0147`, high speed, with HID and UAC2 audio interfaces ([log](../backups/logs/12-uac-before.txt)).
- `SET 0x20 [0]` caused an immediate read error and USB re-enumeration. The device returned as USB full-speed PID `0x0146`, UAC status read `0` (UAC 1.0), and the vendor HID control interface remained available ([write log](../backups/logs/13-uac-write-uac1.log), [device state](../backups/logs/14-uac-after-write-device-state.txt)).
- Firmware, volume, active preset, and band data remained readable over HID PID `0x0146` ([log](../backups/logs/15-uac1-hid-check.log)).
- `SET 0x20 [1]` over PID `0x0146` caused the same re-enumeration back to PID `0x0147`, UAC status `1` (UAC 2.0), and USB high speed ([write log](../backups/logs/16-uac-restore-uac2.log), [restored state](../backups/logs/17-uac-restored-state.log)).
- The app was updated to accept both PIDs. In Chrome, switching to UAC 1.0 disconnected the app; the reconnect chooser listed PID `0x0146`, and the app reconnected showing UAC 1.0 as the current mode. Switching back disconnected again, and the app reconnected to PID `0x0147` showing UAC 2.0.
- After the app round trip, the final native check reported firmware `1.3.0`, UAC byte `1`, volume `60`, active preset `162`, and all three user presets matching the fresh backup ([log](../backups/logs/18-final-state-after-uac-roundtrip.log)).

Chrome's `chrome://device-log/` showed the UAC 1.0 re-enumeration as vendor `10610` (`0x2972`), product `326` (`0x0146`), name `SNOWSKY TINY A`, with the same HID report descriptor. The app previously matched only PID `0x0147`; it now accepts `0x0146` and `0x0147`.

## Save timing and notification check

A fresh backup was taken before this pass. Its presets were identical to the pre-app-save backup, so the current User 3 global gain remained `−3.0 dB`.

- User 1 band 1 gain was changed from `+3.7` to `+3.8 dB` in RAM. The short save acknowledgement for `0x19` payload `a0` arrived `0.048 s` after the command was sent.
- No unsolicited HID report appeared during the following 25-second listen. The earlier save passes also saw none during 12-second listens.
- The working-copy band read `+3.8 dB` after the listen, and switching away and back also showed `+3.8 dB`. A later test showed that preset switching does not reload flash, so this readback does not by itself establish when the flash write completed.
- User 1 was restored from the backup and saved. After a later physical replug, all three user presets matched the backup again.

Exact flash commit time is not observable over HID without removing power. On this firmware, the app sees the short acknowledgement immediately and no delayed notification, so it keeps its conservative "wait a few seconds, then replug" guidance.

## Preset-name encoding and rename

The official web bundle encodes `0x30` as the preset ID followed by UTF-8 bytes. For TINY A it limits input to eight characters and strips characters outside ASCII word characters before sending. The stored names on this unit include bytes that are not valid UTF-8, so the app keeps its tolerant display decoder.

- Live write: payload `a1` plus `TEST_123` was accepted for User 2. The reply echoed the name, the immediate readback was `TEST_123`, and the name survived a physical replug without a `0x19` save.
- The original raw name for User 2 was `a146554e98017c0000`. Writing those exact bytes restored the displayed name `FUN|` and the raw hex matched the backup.
- App-level rename changed User 2 from `FUN|` to `TINY_UI`, showed `Preset name set to TINY_UI.`, and the native helper read `TINY_UI` after Chrome was closed. The original raw bytes were then restored.
- The app now accepts ASCII letters, digits, and underscores up to eight characters, sends the verified payload, and requires the readback to match before reporting success. The rename modal prefills the current name but does not allow a no-op that would silently strip stored punctuation.

## Applied RAM changes and reload behavior

This probe checked whether a preset switch or reset command could reload the saved preset. It cannot on firmware `1.3.0`.

- With User 1 loaded at band 1 `+3.7 dB`, a RAM-only write changed it to `+3.9 dB`.
- Setting the same preset again, switching to User 2 and back, and switching to factory preset `0` and back all left band 1 at `+3.9 dB`.
- `SET 0x1B` returned a short acknowledgement but did not change the working copy in this probe.
- In these tests, a physical replug was the only way that reloaded the saved preset. No Revert to saved button is provided; the user guide documents the replug requirement.

The app's **Reload** control still discards draft edits and reads the current RAM state. Applied changes that were not saved survive that reload and any preset switch until a replug. User 1 was restored from the backup after this probe.

## Chrome accessibility audit

The production build was checked in Chrome on the reference machine:

- Tab order reached the user-preset actions, band controls, and action buttons. Disabled controls were skipped.
- The rename input received focus when its modal opened. Tab stayed inside the dialog, Escape closed it, and focus returned to the trigger button.
- After an asynchronous reload closed its modal, focus returned to the Reload button after the operation finished.
- The 200% zoom layout reflowed the action buttons into two columns without losing their labels.
- Text and control pairs checked with the WCAG contrast formula: body text `16.26:1`, secondary text `9.36:1`, muted text `6.04:1`, focus accent `5.55:1`, field borders `3.85:1`, and white text on the accent `5.95:1`.
- The **Import JSON** file chooser accepted a schema version 1 export. The app loaded ten imported bands and global gain `5.0` into the draft, showed the pending-changes state, and disabled both import buttons while the draft was dirty. A separate draft edit was discarded through Reload's confirmation. No device write was sent by the import.

This was an accessibility-tree and code check, not a screenshot review. Edge, a physical phone viewport, and screen-reader output were not tested.

## Final state after the hardware validation passes

- All three user presets and raw name bytes match the fresh pre-timing backup ([`backups/tiny-a-user-presets-2026-12-27-pre-timing.json`](../backups/tiny-a-user-presets-2026-12-27-pre-timing.json)), including User 3 global gain `−3.0 dB`. The backup was identical to the earlier pre-app-save backup.
- Active preset: User 3 (`162`).
- Hardware volume: 60 / 60.
- UAC mode: 2.0 (PID `0x0147`, USB high speed).
- Flash save `0x19` with the user-slot ID is verified and enabled in the app for recognized user presets, after Apply.
- The app-driven Save click-through and the UAC 1.0/2.0 app round trip passed.
- Preset rename and JSON import were verified in the app; SquigLink text import is recorded below. No Revert to saved button was added because the dongle has no WebHID reload command.
- Firmware: `1.3.0`.

## SquigLink import check (client-only)

The supplied `Tin Hifi C2 Filters.txt` file was selected with **Import SquigLink**. It contains a `Preamp` line and ten `PK` filters with CRLF line endings. The parser mapped the preamp to `−2.0 dB` global gain and the ten filter rows into the draft. The app showed band 1 at `+0.7 dB / 21 Hz`, global gain `−2.0`, and the pending-changes state. Both import buttons were disabled while the draft was dirty. Reload's confirmation discarded the draft. No device write was sent.

At connect the device was on User 3 and read firmware `1.3.0`, UAC 2.0, volume `50`, and global gain `−2.0 dB`. Those values differ from the earlier hardware-validation final state and were left unchanged. The read-only [state check](../backups/logs/32-squiglink-import-state-check.log) confirms it. Unit tests cover the exact file, shelf mapping, disabled filters, filler bands, and rejection paths.

## What is still unverified

- Write semantics for balance, microphone, and LED.
- Exact flash commit timing on firmware `1.3.0`; no delayed save notification was observed within 25 seconds.
- Firmware update and factory reset (deliberately not exercised).
- UAC switching on TINY A firmware versions other than `1.3.0`.
- Behavior on TINY B, other TINY A firmware versions, Edge, Linux, Windows, and browser-restart permission persistence.

## Reproducing these checks

The native helper can back up the user presets and run a controlled save/replug test. Setup and safety steps are in [CONTRIBUTING.md](../CONTRIBUTING.md#hardware-testing).

Report new results with the operating system, browser, device model, firmware version, preset, steps, expected and observed values, and the HID log or backup diff. Remove personal preset names before posting.
