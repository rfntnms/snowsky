# Contributing to Tiny Control

Tiny Control is an open-source WebHID control panel for the SNOWSKY TINY A. Contributions from developers, hardware owners, testers, and writers are welcome.

This guide covers development setup, code guidelines, hardware testing, and pull requests. For the architecture and current tasks, see the [architecture and roadmap](docs/plan.md). For the user guide, see [docs/usage.md](docs/usage.md).

## Ways to help

- **Hardware validation.** Run the app on other TINY A firmware versions, TINY B, or other operating systems and report exact results.
- **Browser testing.** Check Edge, Linux Chrome, Windows Chrome, and HID permission persistence across browser restarts.
- **UI and accessibility.** Improve keyboard use, focus states, mobile layout, contrast, and error states.
- **Protocol work.** Help confirm preset name encoding, save timing, and optional commands. See the [protocol research](docs/research/fiio-web-protocol.md).
- **Documentation.** Fix unclear steps, add reproducible test notes, and keep docs aligned with behavior.
- **Packaging.** Help document static hosting and release builds.

The [open work](docs/plan.md#6-open-work) table lists specific tasks. Open an issue before starting a large change so the approach can be discussed first. Small fixes can go straight to a pull request.

## Development setup

Fork the repository on GitHub, clone your fork, then run:

```sh
cd web
npm install
npm run dev
```

Open <http://127.0.0.1:5173/> in desktop Chrome or Edge. The app needs a TINY A for the device flows, but the unit tests run without hardware.

Run the checks before opening a pull request:

```sh
cd web
npm test
npm run build
```

`npm test` runs the Vitest suite. `npm run build` type-checks with `tsc` and writes the production bundle to `web/dist/`.

## Project layout

```text
web/
  src/lib/                # protocol, TINY A codecs, WebHID controller, response math
  src/hooks/              # device state and operations
  src/components/         # PEQ editor, chart, volume, UAC, diagnostics
docs/                     # user, contributor, validation, and research docs
tools/                    # read-only detector and native save-verification helper
prototype/                # earlier raw WebHID diagnostic page
backups/                  # reference-device backup and validation logs
research-artifacts/       # raw source evidence, bundles, firmware, probes
```

## Code guidelines

- Keep protocol, codec, and response math in `web/src/lib` as TypeScript modules with unit tests. Keep React state and DOM work in hooks and components.
- Add tests for changes to frame encoding, reply parsing, codecs, preset gating, or frequency-response math. `npm test` and `npm run build` must pass.
- Validate values at trust boundaries. Reject NaN, infinite, and out-of-range band values before sending commands.
- Treat the device as the source of truth. Read back after writes and keep the user's selected edit target separate from the device-reported preset.
- Keep factory presets, Close EQ, and unrecognized presets read-only. Enable Save only after Apply and only for recognized user presets.
- Prefer existing helpers and browser APIs over new dependencies. A few lines of code do not justify a new package.
- Follow [DESIGN.md](DESIGN.md) for visual changes. The app uses native controls and the existing CSS tokens.
- Do not describe an unverified command as working. Mark experimental behavior and state what was tested.

The [AGENTS.md](AGENTS.md) file contains additional rules for AI coding agents working in this repository.

## Hardware testing

Only write to a TINY A you can restore. Back up the three user presets before any write:

```sh
python3 -m pip install --target research-artifacts/pylibs hidapi
python3 tools/tinya_save_verify.py backup --out backups/tiny-a-user-presets-YYYY-MM-DD.json
```

The helper adds `research-artifacts/pylibs` to its import path. Close Chrome and any other program using the dongle before running the native helper. On macOS, the terminal may need permission under System Settings > Privacy & Security > Input Monitoring.

Keep the backup file. Review it before committing because preset names can be personal. Test one command at a time, read it back, confirm the value, replug the dongle when testing flash persistence, then restore the original state and verify all three user presets.

Do not test UAC writes or firmware updates without a recovery plan. Firmware updates and factory reset are out of scope for this repository.

Use the [hardware validation matrix](docs/hardware-validation-matrix.md) when testing other TINY A firmware or TINY B. Do not enable a new product ID until its identity, slot mapping, save path, and recovery path are verified.

When reporting hardware results, include:

- Operating system and version
- Browser and version
- TINY A or TINY B
- Firmware version
- Preset used for the test
- Steps to reproduce
- Expected and observed values
- HID log or backup diff, with personal preset names removed

Open an issue or pull request with the results. Reports from other firmware versions and units are useful even when the result is "command timed out" or "not supported".

## Documentation guidelines

- Write for someone who has not seen the device or the repository.
- Describe the test environment by operating system, browser, and firmware version. Avoid personal references such as "my Mac".
- Use relative links for files inside the repository and link to primary sources for external claims.
- Keep the [user guide](docs/usage.md), [roadmap](docs/plan.md), and [validation record](docs/live-validation.md) in sync with the code. If a change alters verified behavior, update the validation record and the roadmap status.
- Use plain language and state what was measured. Do not add marketing claims or unverified numbers.

## Pull requests

Keep each pull request focused. Explain what changed, why it is needed, and what you tested. Include hardware and browser details when the change affects device behavior. Update the docs in the same pull request.

Before opening a pull request:

- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] User-facing behavior is documented in `docs/usage.md`
- [ ] Verified or unverified status is updated in `docs/plan.md` and `docs/live-validation.md` when needed
- [ ] Hardware test details are included when relevant

Do not commit `web/node_modules/`, `web/dist/`, `research-artifacts/pylibs/`, or `research-artifacts/github/clones/`. They are ignored by Git.

## License

Tiny Control is released under the [MIT License](LICENSE). By contributing, you agree that your contributions are licensed under the same terms.
