# Hardware validation matrix

This matrix lists the checks needed before claiming support for another TINY A firmware or TINY B. The reference column is the only completed hardware run so far: one TINY A on firmware `1.3.0` with macOS and Chrome. Do not mark another column passing without a backup, readback, save, physical replug, restore, and another replug.

## Before each run

1. Record the operating system, browser, firmware, USB vendor/product IDs, and whether HID is available.
2. Back up all user presets and record the raw name bytes. Keep the backup outside the device.
3. Make changes in User 1 or User 2, not the user's active curve.
4. Restore the saved state, replug, and compare every user slot, including names and global gain.
5. For UAC changes, have the FiiO Android app available as recovery and expect the HID permission to need a reconnect.

## Matrix

| Check | Reference TINY A, firmware 1.3.0 | Other TINY A firmware | TINY B, firmware 1.4.0 |
| --- | --- | --- | --- |
| USB identity | Pass: UAC 2.0 PID `0x0147`, UAC 1.0 PID `0x0146`; HID Report ID 7 | Pending | Pending; expected PID `0x0148`, confirm on hardware |
| Firmware, band count, volume, UAC read | Pass: `1.3.0`, 10 bands, volume `60`, UAC `2.0` | Pending | Pending |
| User slot mapping | Pass: `160`, `161`, `162`; earlier `1.00` notes used `7`, `8`, `9` | Pending; verify the mapping before saving | Pending; verify the mapping before saving |
| Band write and readback | Pass, including after the device reports working-copy preset `10` | Pending | Pending |
| Global gain write and readback | Pass | Pending | Pending |
| Save `0x19`, physical replug, restore | Pass in native and app-driven tests | Pending | Pending |
| UAC 1.0/2.0 switch and reconnect | Pass: PID `0x0146` or `0x0147`; HID remains available | Pending | Pending |
| Preset name `0x30` | Pass: preset ID plus up to eight ASCII word characters; persisted across replug | Pending; record any length or character limits | Pending; record any length or character limits |
| JSON and SquigLink import/export | Pass in Chrome; JSON and SquigLink imports change only the draft | Same client code; verify again on the host browser | Same client code; verify again on the host browser |
| Save notifications | No unsolicited report within 25 seconds; short ACK observed. Exact flash commit time is not observable without removing power. | Pending | Pending |
| Applied RAM edits survive preset switches | Observed: user and factory switching plus `0x1B` kept the applied edit. Replug loads the saved preset. | Pending | Pending |
| Balance, microphone, and LED writes | Not verified; do not expose as working | Pending | Pending |
| Firmware update and factory reset | Out of scope for the app | Do not test through the app | Do not test through the app |

## Current app scope

The app requests only the two verified TINY A product IDs. TINY B support must not be enabled until its identity, slot mapping, save behavior, and recovery path are recorded here. Firmware updates and factory reset stay out of scope.

For the reference run details, see the [validation record](live-validation.md). For the protocol background, see the [FiiO web protocol research](research/fiio-web-protocol.md).
