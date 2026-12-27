# Tiny Control — custom WebUI for SnowSky TINY A

A local WebHID control surface for the **SNOWSKY TINY A** USB DAC/amp, built to
replace FiiO Control Web at <https://fiiocontrol.fiio.com/welcome>.

**Stack:** Vite 8 + TypeScript + React 19, no backend, no account, no cloud.

## Status: v0.1

The app is in [`web/`](web/) and has been tested live against the attached TINY A
on macOS Chrome.

### Works now

- Connect to the TINY A through **WebHID** (USB vendor `0x2972`, product `0x0147`,
  HID Report ID 7).
- Read firmware (`1.3.0`), active preset, 10 PEQ bands, global gain, user preset
  names, hardware volume, and UAC mode.
- Edit a recognized **User 1–3** preset with Peak, low/high shelf, band-pass,
  low/high-pass, and all-pass filters.
- Apply changed bands and global gain, then verify the device with readback.
- Save the applied state to a user preset with `0x19`; persistence was verified
  with a physical replug.
- Predicted frequency-response curve and JSON snapshot export.
- Set hardware volume `0–60` with readback confirmation.
- Read UAC mode; UAC switching is present behind an explicit experimental-risk
  confirmation.
- Raw TX/RX diagnostics with copy-to-clipboard.

### Deliberately gated

- **Factory presets, Close EQ, and unrecognized preset 10 are read-only.**
  Editing unlocks only after selecting User 1, User 2, or User 3.
- **Save requires Apply first.** The button is disabled while there are unsaved
  draft changes, so flash always receives the state that was just read back.
- **UAC switching (`0x20`) is unverified on TINY A.** The official web client
  uses this command for other FiiO models, and older hardware notes warn that a
  UAC1 re-enumeration may remove the vendor HID channel. The app requires a
  checkbox acknowledgement before sending it. It was **not** exercised during
  validation. Recovery may require a replug or the FiiO Android app.

## Run the app

Requires Node.js `20.19+` or `22.12+` (Vite 8).

```sh
cd web
npm install
npm run dev
```

Open <http://127.0.0.1:5173/> in **desktop Chrome or Edge**.

For the production bundle:

```sh
cd web
npm run build
npm run preview
```

Open <http://127.0.0.1:4173/>. The app must be served from `https://` or a
loopback address because WebHID requires a secure context.

### Browser and device notes

- WebHID is available in desktop Chrome/Edge 89+; it is not available in Safari,
  Firefox, or mobile browsers.
- Close FiiO Control and any other tab using the dongle before connecting.
- The TINY A is a USB-C wired DAC/amp. It does **not** expose a Bluetooth control
  channel; there is no BLE pairing step.
- The HID device is opened with Report ID 7. The first frame byte in
  `inputreport` is the FIIO frame, not the report ID.

## Tests

```sh
cd web
npm test
npm run build
```

The suite covers CRC/frame encoding, tolerant reply parsing, band/gain/preset
codecs, name sanitization, preset gating, high-Q readback tolerance, and biquad
frequency-response math. At the time of writing: **27 tests passing**, production
build succeeds.

## What was verified live

Full evidence and raw observations: [Live validation](docs/live-validation.md).

| Check | Result |
|---|---|
| CoreAudio sees `SNOWSKY TINY A` | Yes — USB, FIIO, default output, 48 kHz |
| Chrome WebHID opens Report ID 7 | Yes — Chrome 159, macOS 27.2.1 |
| Read full state | Yes — firmware 1.3.0, 10 bands, gain, names, volume 60, UAC 2.0 |
| Switch preset | Yes — selected User 3 · FH3 and confirmed |
| Apply PEQ band edit + readback | Yes — two consecutive edits in the working-copy context |
| Restore original band value | Yes — band 1 back to −3.6 dB |
| Global-gain write + readback | Yes — −2.0 → −1.0 → −2.0 dB |
| Set hardware volume | Yes — 60 → 59 → readback → 60 |
| UAC gate | Confirmation modal verified; write **not** sent |
| Flash save (`0x19`) | **Verified** — User 1 test change survived a physical replug; original restored and saved |
| Restore verification | **Passed** — all three user slots match the pre-test backup after replug |
| UAC write (`0x20`) | **Not exercised** |

## Corrected device-state note

The first validation pass saw preset `10` with global gain `−2.0 dB`, band 1 at
`−3.6 dB / 20 Hz / Q 1.00`, band 2 at `+2.0 dB`, and band 3 at `−0.6 dB`. A
later pass showed the same values stored in **User 3 · FH3** (`162`). Preset `10`
turns out to be the device's working-copy context after edits, not lost data.

For the save test, User 1 band 1 was moved from `+3.7` to `+3.8 dB`, saved, and
confirmed to survive a physical replug. User 1 was then restored from a full
backup (including compensating for the dongle's high-Q rounding), saved again,
and after a second replug **all three user presets matched the original backup**.
At the end of validation the device was on **User 3 · FH3** with the original
curve, volume `60 / 60`, and UAC `2.0`. No UAC write was sent.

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
research-only dependencies; it is not needed to run the app.

## Recommended next steps

1. Optionally verify the UAC write on a unit with a known recovery path.
2. Add a “revert to saved preset” action (currently a working copy can be
   discarded by replugging or switching away and back).
3. Test Edge and browser-restart permission persistence.
4. Optional polish: preset import/export using FiiO's PEQ XML format, custom
   preset renaming, and a more detailed capability matrix.

## More documentation

- [Implementation plan](docs/plan.md)
- [Live validation](docs/live-validation.md)
- [Protocol research](docs/research/fiio-web-protocol.md)
- [Device research](docs/research/tinya-device.md)
- [Earlier raw WebHID prototype](prototype/index.html)
- [Detector script](tools/detect-tinya.sh)
