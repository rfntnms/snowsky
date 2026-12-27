# Tiny Control

A local WebHID control surface for the **SNOWSKY TINY A** USB DAC and headphone
amplifier. It was built to replace FiiO Control Web at
<https://fiiocontrol.fiio.com/welcome> for this device.

Tiny Control reads the dongle's firmware, preset names, 10-band parametric EQ,
global gain, hardware volume, and UAC mode. It edits User 1 to User 3, applies and
saves changes, draws a predicted frequency-response curve, exports a JSON
snapshot, and logs raw HID frames.

The app is at v0.1 and its source is in [`web/`](web/). It has been tested live
against an attached TINY A on macOS Chrome. It runs in your browser with no
backend, account, or cloud service.

**Stack:** Vite 8, TypeScript, React 19.

## What you need

- Node.js `20.19+` or `22.12+` to run or build the app from source (Vite 8).
- Desktop Chrome 89+ or Edge 89+. WebHID is not available in Safari, Firefox, or
  mobile browsers.
- The SNOWSKY TINY A connected over USB-C.
- Close FiiO Control and any other tab using the dongle.
- Serve the app from `https://` or a loopback address (`http://127.0.0.1` or
  `localhost`). WebHID requires a secure context.

## Run the app

```sh
cd web
npm install
npm run dev
```

Open <http://127.0.0.1:5173/> in desktop Chrome or Edge.

For the production bundle:

```sh
cd web
npm run build
npm run preview
```

Open <http://127.0.0.1:4173/>.

## Use the app

1. Click **Connect TINY A** and pick the dongle in the browser dialog. If the app
   cannot open the device, close FiiO Control or any other tab using the TINY A
   and try again.
2. Choose a preset from the **Preset** list. Factory presets, Close EQ, and any
   unrecognized preset are read-only. Select **User 1**, **User 2**, or **User 3**
   to enable the EQ editor.
3. Edit the EQ. Choose a filter for each band (Peak, Low shelf, High shelf, Band
   pass, Low pass, High pass, or All pass), then set frequency, gain, and Q. Bands
   accept 20 Hz to 20 kHz, -12 dB to +12 dB gain, and Q 0.25 to 8. The global gain
   slider also runs from -12 dB to +12 dB. The chart redraws from the draft values
   as you edit.
4. Click **Apply changes** to write the changed bands and global gain to the
   dongle's RAM. Tiny Control reads the values back and reports a mismatch if the
   device did not accept them.
5. Click **Save to flash** to store the applied state in the selected user preset.
   The button is disabled while edits are pending, so apply first. After saving,
   wait a few seconds and replug the dongle to confirm the preset survived.
6. Move the **Volume** slider and click **Set volume** to change hardware volume
   from 0 to 60. The app reads the value back after each change.
7. UAC mode is shown in the same panel. Tiny Control reads the current mode.
   Switching it is experimental and guarded by a confirmation, as described under
   [Limits and safety](#limits-and-safety).
8. Click **Export JSON** to download a snapshot of the current device state,
   including firmware, preset, bands, global gain, volume, UAC version, and preset
   names.
9. Open **HID log** at the bottom of the page to inspect every frame sent and
   received in the session. **Copy log** copies the log for a problem report.

Selecting another preset, clicking **Reload**, or disconnecting with unsaved
edits opens a confirmation dialog. Confirming discards the draft. The app then
switches the preset, reloads the device state, or closes the connection.

## Limits and safety

- Factory presets, Close EQ, and unrecognized presets are read-only. Editing is
  enabled only after you select User 1, User 2, or User 3.
- Save requires Apply first. The button stays disabled while the draft has
  unsaved changes, so flash receives the state that was just read back.
- UAC mode is read from the device. Switching it is experimental on TINY A
  firmware `1.3.0`: the official web client uses command `0x20` for other FiiO
  models, and a UAC 1.0 re-enumeration may remove the vendor HID control channel.
  Audio pauses during the switch. If the device disappears, replug it. If the HID
  channel is still missing, restore UAC 2.0 from the FiiO Android app. The app
  requires you to check the confirmation box before it sends the switch. This
  write was not exercised during validation.

## What was verified live

Full evidence and raw observations are in [Live validation](docs/live-validation.md).

| Check | Result |
|---|---|
| CoreAudio sees `SNOWSKY TINY A` | Yes, USB, FIIO, default output, 48 kHz |
| Chrome WebHID opens Report ID 7 | Yes, Chrome 159, macOS 27.2.1 |
| Read full state | Yes, firmware 1.3.0, 10 bands, gain, names, volume 60, UAC 2.0 |
| Switch preset | Yes, selected User 3 · FH3 and confirmed |
| Apply PEQ band edit and read back | Yes, two consecutive edits in the working-copy context |
| Restore original band value | Yes, band 1 back to −3.6 dB |
| Global-gain write and readback | Yes, −2.0 → −1.0 → −2.0 dB |
| Set hardware volume | Yes, 60 → 59 → readback → 60 |
| UAC gate | Confirmation modal verified; write not sent |
| Flash save (`0x19`) | Verified, a User 1 test change survived a physical replug; original restored and saved |
| Restore verification | Passed, all three user slots match the pre-test backup after replug |
| UAC write (`0x20`) | Not exercised |

## Tests

```sh
cd web
npm test
npm run build
```

The suite covers CRC and frame encoding, tolerant reply parsing, band, gain, and
preset codecs, name sanitization, preset gating, high-Q readback tolerance, and
biquad frequency-response math. At the time of writing, 27 tests pass and the
production build succeeds.

## Device notes

- The TINY A is a USB-C wired DAC and headphone amplifier. It does not expose a
  Bluetooth control channel, so there is no BLE pairing step.
- The HID device is opened with Report ID 7. The first frame byte in
  `inputreport` is the FIIO frame, not the report ID.
- Preset `10` is the dongle's working-copy context after edits, not a lost preset.
  The [Live validation](docs/live-validation.md) record explains how this was
  confirmed.

## Project layout

```text
web/                     # the Vite + TypeScript + React app
  src/
    lib/                 # protocol, TINY A codecs, WebHID controller, response math
    hooks/               # device state and operations
    components/          # PEQ editor, chart, volume, UAC, diagnostics
docs/
  plan.md                # architecture, phases, risks, gates
  live-validation.md     # what was observed live and current device state
  research/
    fiio-web-protocol.md # detailed framing/command/preset research
    tinya-device.md      # device identity, official support, macOS notes
prototype/
  index.html             # earlier raw WebHID diagnostic page
tools/
  detect-tinya.sh        # read-only macOS detector
  tinya_save_verify.py   # native hidapi backup/save/restore verification CLI
backups/
  tiny-a-user-presets-2026-12-27.json  # pre-test backup of User 1–3
  logs/                  # backup, save, replug, and restore evidence
research-artifacts/      # fetched pages, bundles, upstream clones, firmware, probes
```

`research-artifacts/` is roughly 345 MB of primary-source evidence and
research-only dependencies. It is not needed to run the app.

## Known gaps and next work

- UAC switching has not been exercised on TINY A. Test it on a unit with a known
  recovery path before relying on it.
- There is no action to revert a working copy to the saved preset yet. Replugging
  the dongle, or switching away and back, discards the working copy.
- The app has not been tested in Edge, and permission persistence across browser
  restarts is unverified.
- Import and export in FiiO's PEQ XML format, custom preset renaming, and a more
  detailed capability matrix are optional future work.

## More documentation

- [Implementation plan](docs/plan.md)
- [Live validation](docs/live-validation.md)
- [Protocol research](docs/research/fiio-web-protocol.md)
- [Device research](docs/research/tinya-device.md)
- [Earlier raw WebHID prototype](prototype/index.html)
- [Detector script](tools/detect-tinya.sh)
