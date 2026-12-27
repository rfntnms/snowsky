# Live TINY A validation on the reference unit, 2026-12-27

This is the raw observation log from the v0.1 validation pass on a reference
TINY A unit. It is kept as primary evidence for
[docs/live-validation.md](../docs/live-validation.md). The static-research
pass did not operate the device.

## Environment

- Host: reference machine, macOS 27.2.1.
- Browser: Chrome 159.
- API: Chrome WebHID.
- Device: attached as USB `2972:0147` (SNOWSKY TINY A), report ID `7`.
- Connection succeeded. The WebHID chooser displayed device rows, but macOS AX
  exposed only an empty table; clicking inside the table enabled **Connect**.
  FiiO's official chooser behaved the same way and connected successfully after
  that interaction.

## Observations

- **Firmware GET `0x0B`** returned payload `[01 03 00]` (version 1.3.0), not an
  ASCII string, on this firmware.
- A 63-byte `inputreport` event has the FiiO frame starting at data byte 0; the
  HID Report ID is not included in `event.data`.
- Device replies use a **device-side incrementing sequence**, not an echo of the
  host sequence. Example: host sequence `0` produced a reply sequence `0x3f`.
  Matching by header + command worked; matching by host sequence did not.
- GET replies with payload length ≥2 had the normal CRC + stop byte. However,
  the `0x0B` firmware and `0x30` PEQ_NAME replies can omit CRC and/or contain
  stale trailing bytes after the payload. Do not reject them based on CRC or
  trailer fields.
- `SET_PEQ_PRE` (`AA 0A`, command `0x16`, len 1, payload preset id) returned an
  `AA 0A` acknowledgement with command `0x16`, len 1, payload `0x00`. The active
  preset then changed asynchronously: an immediate GET was stale (`0`), while a
  later GET returned the new id. A settle/readback loop is required.
- The first active-preset read returned `10`; later, after using the official web
  UI/navigation, it returned `162` (`0xA2`). A later set from `0` back to `10`
  was acknowledged, read back as `0` on immediate polls, and later read back as
  `10` on a check several minutes later. Preset transitions can be slow.
- The live Device page listed these labels: Jazz, Pop, Rock, Dance, R&B, Classic,
  Hip-Pop, `TINC2,\x02`, `FUN<bad byte>\x01|`, FH3, Close EQ. These include
  preset IDs/labels beyond the current bundle's static TINY A table
  (`0–6`, `160–162`, `240`); the mapping needs live confirmation.
- Reading names for ids 160 and 161 returned the two corrupted-looking labels
  above. The reply payload format was `[id, 8 name bytes]`. The official Device
  page rendered three custom-preset buttons: the two names decoded from
  `0xA0`/`0xA1`, plus `FH3` (consistent with the third user slot at `162`).
- `0x02` volume output returned `0x3c` (60).
- `0x07` balance returned `00 00`.
- `0x20` UAC_VERSION returned `01`.
- `0x1A` EQ switch, `0x01` VOL_MAX, `0x08` output switch, and `0x04` filter mode
  all timed out (unsupported).
- `0x06` LED_LIGHT returned `01`.

## Not tested here

- No write to `0x20` UAC_VERSION was attempted.
- No persistent preset save was established.
- Volume/balance writes and name writes were not reported in this live pass.

## Interpretation of the preset numbering

The evidence strongly suggests firmware 1.3.0 uses `160`/`161`/`162` for the
three user slots, while the upstream 1.00 hardware notes used `7`/`8`/`9`. This
is therefore best framed as a firmware-version-dependent numbering change, not
merely unresolved equivalence. Persistent-save behavior was later confirmed on
firmware 1.3.0; see the follow-up section below. State `10` is reachable, but
its semantic meaning and the unexpectedly long settle time remain unresolved.

## Follow-up v0.1 app validation (same unit)

- User 3 · FH3 (`162`) was confirmed to hold the original curve: global gain
  `-2.0 dB`, band 1 `-3.6 dB / 20 Hz / Q 1.00`, band 2 `+2.0 dB`, band 3
  `-0.6 dB`.
- After applying a band write, the device can report active preset `10` while
  the chosen user preset remains the edit target. A second band write in that
  working-copy context was accepted and read back. The app now tracks the user
  preset separately from the device-reported preset.
- Band writes, global-gain writes, and volume writes were verified by readback
  and restored to their original values.
- UAC write was gated behind an explicit confirmation and was not sent.
- Save (`0x19`) was not sent. The final state was User 3 · FH3 active with the
  original curve, volume `60`, UAC `2.0`.

## Follow-up save verification (native hidapi, same unit)

- Backed up all three user presets to `backups/tiny-a-user-presets-2026-12-27.json`.
- User 1 (`0xA0`) band 1 gain was changed `+3.7 → +3.8 dB`, read back, and saved
  with `0x19` payload `a0`. The response was the short acknowledgement
  `00 EE 01 EB ...`; no unsolicited broadcast was seen in a 12-second listen.
- After a physical replug, User 1 still read `+3.8 dB`. Save persistence on
  firmware 1.3.0 is verified.
- User 1 was restored from backup. High-Q values needed small write
  compensation (`6.82` read back as `6.84`; writing `6.80` read back as `6.82`).
  After compensation the readback matched the backup.
- After a second physical replug, User 1, User 2, and User 3 all matched the
  original backup. The device was left on User 3 (`162`).

## Follow-up app Save and UAC round trip (same unit)

- A fresh backup was taken because the current state had User 3 global gain
  `−3.0 dB`, not the earlier `−2.0 dB`:
  `backups/tiny-a-user-presets-2026-12-27-pre-app-save.json`.
- In the production app, User 1 band 1 gain was changed `+3.7 → +4.7 dB` with
  the slider, applied, then saved with the app's **Save to flash** button and
  confirmation. The app showed `Save acknowledged for User 1 · TINC2,.`.
- After a physical replug, User 1 still read `+4.7 dB`. User 1 was restored
  from the fresh backup; after another physical replug all three user presets
  matched the fresh backup, including User 3 at `−3.0 dB`.
- UAC 2.0 → 1.0: `SET 0x20 [0]` caused an immediate read error and USB
  re-enumeration to full-speed PID `0x0146`. UAC status read `0`, and the HID
  interface remained available. Firmware, volume, preset, and band reads
  worked over PID `0x0146`.
- UAC 1.0 → 2.0: `SET 0x20 [1]` over PID `0x0146` re-enumerated the dongle to
  high-speed PID `0x0147`; UAC status read `1`.
- The app was updated to accept both PIDs. The app-level round trip in Chrome
  disconnected during each switch, reconnected to PID `0x0146` (UAC 1.0), and
  then reconnected to PID `0x0147` (UAC 2.0).
- Final native check: firmware `1.3.0`, UAC byte `1`, volume `60`, active
  preset `162`, and all three user presets matching the fresh backup. Logs are
  `backups/logs/08...18`.

## Follow-up save timing, preset naming, and reload probes

- Took a fresh pre-timing backup. It was identical to the pre-app-save backup,
  including User 3 global gain `−3.0 dB`.
- User 1 band 1 was changed `+3.7 → +3.8 dB` in RAM. `SET 0x19` with `a0`
  returned a short ACK after `0.048 s`. No unsolicited report appeared during
  the next 25 seconds. User 1 was restored from backup.
- User 2 name write payload `a1` + `TEST_123` read back exactly and survived a
  physical replug without a `0x19` save. The original raw name
  `a146554e98017c0000` was restored exactly. The app rename flow changed
  User 2 to `TINY_UI`; native readback confirmed it, then the original bytes
  were restored again.
- Applied RAM changes to User 1 band 1 (`+3.9 dB`) survived setting the same
  preset, switching to User 2 and back, switching to factory `0` and back, and
  `SET 0x1B`. `0x1B` returned a short ACK but did not reset the working copy.
  A physical replug was the only tested way to reload the saved preset.
- Final replug check: all three user presets and raw names matched the
  pre-timing backup; firmware `1.3.0`, UAC `2.0`, volume `60`, active preset
  `162`. Logs are `backups/logs/19...31`.
