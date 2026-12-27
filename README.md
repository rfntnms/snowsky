# Tiny Control

Tiny Control is a local WebHID control panel for the SNOWSKY TINY A USB DAC and headphone amplifier. It runs in desktop Chrome or Edge and talks to the dongle directly over USB HID. There is no backend, account, or cloud service.

The app reads firmware, preset names, the 10-band parametric EQ, global gain, hardware volume, and UAC mode. It edits User 1 to User 3, applies changes with readback, saves them to flash, renames user presets, imports Tiny Control JSON and SquigLink text, exports JSON snapshots, draws a predicted frequency-response curve, and logs raw HID frames.

**Status:** v0.1. The app has been validated on a reference TINY A running firmware 1.3.0 on macOS with Chrome. Other firmware versions, operating systems, and browsers still need testing. See the [validation record](docs/live-validation.md).

## Requirements

- Node.js 20.19+ or 22.12+ for the Vite 8 toolchain
- Desktop Chrome 89+ or Edge 89+
- A SNOWSKY TINY A connected over USB-C
- The app served from `https://` or a loopback address (`http://127.0.0.1` or `localhost`)

WebHID is not available in Safari, Firefox, or mobile browsers. Close FiiO Control and any other tab that is using the dongle before connecting.

## Run locally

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

The full walkthrough is in the [user guide](docs/usage.md). The main flow is:

1. Click **Connect TINY A** and choose the dongle in the browser dialog.
2. Select **User 1**, **User 2**, or **User 3** from the preset list.
3. Edit the EQ, click **Apply changes**, then click **Save to flash**.

Factory presets, Close EQ, and unrecognized presets are read-only. Save stays disabled until the current edits have been applied.

Use **Rename preset** to change a user preset name. **Import JSON** loads a Tiny Control export, and **Import SquigLink** loads SquigLink parametric text. Both fill only the draft for review and do not write the dongle until you apply the changes.

## Tests and build

```sh
cd web
npm test
npm run build
```

The unit tests run without hardware and cover frame encoding, reply parsing, codecs, preset gating, and frequency-response math. The build type-checks the project and writes the production bundle to `web/dist/`.

## Contributing

Contributions are welcome from developers, TINY A owners, and people testing other browsers or operating systems. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, hardware testing, and pull request guidance.

The [roadmap](docs/plan.md#6-open-work) lists open tasks, including hardware validation, browser testing, accessibility, protocol research, and documentation. Open an issue before starting a large change so the approach can be discussed first. Small fixes can go straight to a pull request.

## Safety and limits

- Only User 1, User 2, and User 3 are editable. Factory presets, Close EQ, and unrecognized presets are read-only.
- Save is available only after Apply, so flash receives the state that was just read back.
- Applied RAM changes survive preset switches. Replug the dongle to discard applied changes that were not saved. **Reload** only discards the draft and reads the current RAM state.
- **Import JSON** and **Import SquigLink** validate their formats and change only the draft. Neither writes or saves the dongle.
- UAC switching is verified on firmware 1.3.0. It re-enumerates the dongle and interrupts audio: UAC 1.0 appears as PID `0x0146`, and UAC 2.0 returns to `0x0147`. Reconnect after switching; other firmware versions still need testing. See [Limits and safety](docs/usage.md#limits-and-safety).
- Firmware updates, factory reset, LED control, and channel balance are not implemented.
- The dongle accepts HID writes from any page or process you grant access to. Only run the app from a trusted local origin and only grant device access to code you trust.

## Documentation

| Document | What it covers |
| --- | --- |
| [User guide](docs/usage.md) | Running the app, editing presets, safety limits, and troubleshooting |
| [Contributing guide](CONTRIBUTING.md) | Development setup, code guidelines, hardware testing, and pull requests |
| [Architecture and roadmap](docs/plan.md) | How the app is built, what is verified, and open work |
| [Validation record](docs/live-validation.md) | Live results on the reference TINY A and firmware 1.3.0 |
| [Hardware validation matrix](docs/hardware-validation-matrix.md) | Pending checks for other firmware and TINY B |
| [FiiO web protocol research](docs/research/fiio-web-protocol.md) | Transport, frame format, command reference, and protocol risks |
| [TINY A device research](docs/research/tinya-device.md) | Device identity, official support, firmware, and third-party references |
| [Design direction](DESIGN.md) | Visual identity, palette, typography, and interaction rules |
| [Agent instructions](AGENTS.md) | Rules for AI coding agents working in this repository |

Raw research evidence, downloaded pages, bundles, and firmware files live in `research-artifacts/`. That directory is not needed to run the app.

## Project layout

```text
web/                      # Vite + TypeScript + React app
  src/lib/                # protocol, TINY A codecs, WebHID controller, response math
  src/hooks/              # device state and operations
  src/components/         # PEQ editor, chart, volume, UAC, diagnostics
docs/                     # user, contributor, validation, and research docs
tools/                    # read-only detector and native save-verification helper
prototype/                # earlier raw WebHID diagnostic page
backups/                  # reference-device backup and validation logs
research-artifacts/       # raw source evidence, bundles, firmware, probes
```

## License

Released under the [MIT License](LICENSE). By contributing, you agree that your contributions are licensed under the same terms.
