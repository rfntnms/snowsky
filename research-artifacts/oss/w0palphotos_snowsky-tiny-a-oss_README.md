# snowsky-tiny-a

python3 -m snowsky_tiny_a is a native Linux configurator for the FiiO SNOWSKY TINY A / TINY B
(USB `2972:0147` / `2972:0148`), SpaceTouch SPV4040 DSP dongles. It talks to the
vendor HID control interface directly over hidraw and handles 10-band parametric
EQ, gain, presets, volume, balance and mic. Pure Python, no daemon. The protocol
was reverse engineered from the FiiO Control **web bundle**
(`fiiocontrol.fiio.com/static/js/index-Cv2NOJmJ.js`), cross-checked against
`ja11-config` (KT02H20) / `fiiocontrol-oss`, and verified with live hidraw
experiments + Windows-VM USBPcap captures. The Android app is NOT analyzed yet
(APK pull pending) — see `docs/verify/mic-capture-interface.md`.

<a href="PROTOCOL.md">Protocol notes</a> -
<a href="REVERSING.md">How it was reverse engineered</a> -
<a href="docs/CAPTURE-GUIDE.md">USB capture guide (Windows VM + USBPcap)</a> -
<a href="TESTING.md">Testing without installing</a> -
<a href="docs/verify/README.md">Verification log</a>

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.9%2B-blue.svg)](pyproject.toml)
[![Platform](https://img.shields.io/badge/platform-linux-lightgrey.svg)](#install)

**Official resources:** [Product (FiiO TINY A/B)](https://www.fiio.com/tiny) -
[FiiO Control Web (Chrome, WebHID)](https://fiiocontrol.fiio.com/welcome) -
[Firmware TINYA.bin](https://fiio-bluetooth.fiio.net/TINY/TINYA.bin) /
[TINYB.bin](https://fiio-bluetooth.fiio.net/TINY/TINYB.bin)

python3 -m snowsky_tiny_a supports:

- reading and writing all 10 PEQ bands (20 Hz–20000 Hz, −12 … +12 dB, Q 0.1–10, filter types PEAK / LOW_SHELF / HIGH_SHELF / BAND_PASS / LOW_PASS / HIGH_PASS / ALL_PASS) — Q=0 is rejected (DSP `inf` → glitch)
- global preamp / master gain (−12 … +12 dB), EQ preset switch and EQ on/off
- DAC digital filter (FAST-LL / FAST-PC / SLOW-LL / SLOW-PC / NON-OS where exposed)
- volume `0..60` (`60A/120B` max) and channel balance (`[R, L]` wire layout) — verified
- **In-line mic on/off** (`mic on|off`, read + write verified; DSP-level flag)
- persistent Save-to-Flash to user slot 7/8/9 (verified across replug on laptop and phone)

**Verified working:** `peq list/set/reset`, `gain`, `switch`, `save`, `vol`,
`vol-max`, `balance`, `mic`, presets export/import.
**Not working / unknown:** `led on|off` — frames accepted (cmd `0x33` mode byte)
but the LED does not visibly change on TINY A; opcode needs Android-app capture.
`uac` — the UAC 1.0/2.0 toggle exists **only in the Android app** (web bundle has
no UAC command; web cmd `0x10` is screen-orientation).

- named presets that capture device state together, import/export as JSON (no login)
- automatic read-back verification and factory reset recovery

> **Persistence model (SOLVED):** The device has 7 **factory ROM** presets (0–6, `F0`) + **3 user flash slots (7/8/9)**. Band writes and saves are silently discarded on factory slots — that's why settings "reverted" to the factory `250 +3.0 / 500 +2.4 / 16000 +4.0` profile. `save` now commits to **user slot 7** and boot restores it automatically; `peq set` + `save` persist across unplug/replug on laptop **and** phone. Details + proof: `docs/verify/save-flash.md`, protocol notes: `PROTOCOL.md`.

The same SPV4040 reference design is sold as JCALLY JM11, Tangzu YinXiangNang,
CrinEar Protocol Micro and others — cross-flash and driver reuse is expected
(see `docs/specs/spacetouch-spv4040.md`).

## Device topology

```
Bus 001 Device 029: ID 2972:0147 FiiO SNOWSKY TINY A  bcdDevice 1.00  Full-Speed

Configuration 1:
  Interface 0 (HID vendor/config)   EP 6 IN  interrupt 64B  -> /dev/hidraw1
                                    EP 5 OUT interrupt 64B
    HID Report Descriptor (74 bytes):
      Report ID 3:  Consumer Control (Volume Up/Down, Mute, Play/Pause) 1 byte
      Report ID 0x4B (75): vendor FF01, 63-byte bi-directional config channel (IN 0x01, OUT 0x02)
      Report ID 0x07 (7):  vendor FF01, 63-byte bi-directional config channel (IN 0x03, OUT 0x04)  <- TINY A/B active
  Interface 1 (Audio Control, UAC2)  no EPs, clock source 48 kHz SOF-synced
  Interface 2 (Audio Streaming OUT, PCM 16/24-bit,  adaptive,  32–384 kHz + DSD256)
  Interface 3 (Audio Streaming IN,  PCM 16-bit mic,   asynchronous)
```

The FiiO Control web app and the Android app both use **WebHID / hidraw Report ID 7**
with a custom `AA/BB` framing (see `PROTOCOL.md`). The ALSA UAC2 path is untouched
— `python3 -m snowsky_tiny_a` only claims `interface 0` via hidraw, so PipeWire/ALSA keep
playing while you tune.

## Installation

There are no packages yet, so run it from source:

```sh
git clone https://github.com/w0palphotos/snowsky-tiny-a-oss.git
cd snowsky-tiny-a-oss

# one-time: allow your user to talk to the dongle (Fedora/Debian/Arch)
sudo cp udev/70-snowsky-tiny-a.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules && sudo udevadm trigger
# re-plug TINY A after this, or: sudo chmod 666 /dev/hidraw1  (until replug)
# Static MODE="0666" (uaccess dropped: logind ACL can miss replug events -> 0600)

# run without installing anything
python3 -m snowsky_tiny_a show
python3 -m snowsky_tiny_a peq list
```

An editable install (`pip install -e .`) additionally gives you the `snowsky-tiny-a` command (same CLI, shorter to type).
If that command behaves like an older version, see [TESTING.md](TESTING.md).

### The `connect error` on https://fiiocontrol.fiio.com/welcome (Fedora)

The web app uses **WebHID** (`navigator.hid.requestDevice`). On Fedora it fails
with a generic `connect error` (no devtools log) for three common reasons, all
host-side:

1. **Not HTTPS or not Chromium.** WebHID requires a secure context and a
   Chromium-based browser (Chrome/Edge/Brave). Firefox does not implement WebHID.
2. **`hid-generic` already claimed the device.** The kernel binds
   `/dev/hidraw1` to `hid-generic`. Chrome can still open it, but some Fedora
   builds keep the interface busy. Unbind or apply the udev rule with
   static `MODE="0666"` and replug.
3. **Permission.** Without the udev rule, `hidraw` is `root:root 0600` and the
   browser (running as you) gets `NotAllowedError` which the minified web app
   maps to `connect error`. Fix: the rule above then `sudo chmod 666 /dev/hidraw1`
   for the current session. After replug host `tcpdump` has **no `usbmon`** on this
   kernel (`tcpdump -D` lists only `any/lo`); **use Windows VM + USBPcap** for
   capture (see `docs/CAPTURE-GUIDE.md`).

Verify: `lsusb -v -d 2972:0147`, `cat /sys/class/hidraw/hidraw1/device/uevent`
should show `HID_ID=0003:00002972:00000147`, and
`cat /sys/class/hidraw/hidraw1/device/report_descriptor | od -An -tx1`
must equal the descriptor above. If that matches but the site still shows
`connect error`, the fault is exactly the browser/host permission flow —
not the firmware. `python3 -m snowsky_tiny_a` bypasses the browser entirely via hidraw.

## Usage

```sh
python3 -m snowsky_tiny_a show                     # panel (--json for scripts)
python3 -m snowsky_tiny_a info                     # list hidraw nodes + report descriptor

python3 -m snowsky_tiny_a peq list                 # dump 10 bands + global gain + switch
python3 -m snowsky_tiny_a peq list --json
python3 -m snowsky_tiny_a peq set 0 --freq 100 --gain 3.5 --q 0.71 --type peak
python3 -m snowsky_tiny_a peq set 1 --freq 1000 --gain -2.0 --q 1.2 --type low_shelf
python3 -m snowsky_tiny_a peq reset                # flat +0dB keep 32..16000 Hz
python3 tools/reset_gain_zero.py               # flat +0dB -> flash user slot 7 (persists)
python3 tools/reset_to_zero.py                 # 0Hz 0dB raw zero -> flash user slot 7

python3 -m snowsky_tiny_a gain                     # get global preamp
python3 -m snowsky_tiny_a gain -2.5                # set -12..12 dB
python3 -m snowsky_tiny_a switch on|off            # EQ bypass (separate FLASH item)
python3 -m snowsky_tiny_a save                     # commit RAM -> flash user slot 7 (persists; boot loads it)
python3 -m snowsky_tiny_a save --preset 8          # save to user slot 8 (7/8/9 only commit; 0-6/F0 are ROM)
python3 -m snowsky_tiny_a uac                       # UAC toggle = ANDROID APP ONLY (opcode unknown; prints status)
python3 -m snowsky_tiny_a vol 30                   # Audio 0..60
python3 -m snowsky_tiny_a vol-max 120              # 60A / 120B max steps (write-only)
python3 -m snowsky_tiny_a balance -5               # R/L -12..12 (read + write; positive = RIGHT)
python3 -m snowsky_tiny_a led on|off               # LED — NOT WORKING on TINY A (frames accepted, no visible change)
python3 -m snowsky_tiny_a mic on|off               # in-line mic (read + write verified)

python3 -m snowsky_tiny_a preset save my-vocal -d "vocal boost"
python3 -m snowsky_tiny_a preset apply my-vocal --yes
python3 -m snowsky_tiny_a export my-vocal.json
python3 -m snowsky_tiny_a import my-vocal.json --yes
python3 -m snowsky_tiny_a reset --yes              # factory reset recovery path
python3 -m snowsky_tiny_a hid-test                 # low-level AA/BB roundtrip with seq/chk hex dump
```

PEQ math: the hardware implements RBJ biquads at 48 kHz. The same
`MNe`/`aX`/`U8e` functions as the web app are used to preview the curve
(`snowsky_tiny_a/dsp.py`). A `+5 dB` boost typically wants `gain -5 dB` of
preamp headroom to avoid clipping. `Q=0` is rejected (`q 0.1..10`, `snowsky_tiny_a/protocol.py:59`).

## Device specifications

Cross-checked against the SPV4040 SoC reference, FiiO spec pages and live
`lsusb -v` / OTA binaries (`TINYA.bin`, `TINYB.bin`, 126 kB):

| Spec          | Value                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------- |
| SoC           | SpaceTouch SPV4040, Andes D25F (RV32IMAF) @ 120 MHz, 128 kB SRAM + 256 kB Flash, QFN40                                |
| DAC           | 105 dB SNR, THD+N −90 dB, capless direct-drive, 32-bit / 384 kHz PCM, DSD256                                          |
| Output        | TINY A: 3.5 mm SE + Type-C passthrough charging (PD/QC up to 20V/2A)                                                  |
|               | TINY B: 3.5 mm SE + 4.4 mm balanced (single-ended internally, dual-output)                                            |
| Power         | A: 45 mW @ 16 Ω / 34 mW @ 32 Ω · B: 68 mW @16 Ω (3.5 mm) / 45 mW @16 Ω (4.4 mm)                                       |
| Compatibility | Android / iOS / HarmonyOS / Windows / macOS / Linux / Switch / PS5 (UAC1/UAC2)                                        |
| Tuning        | 10-band PEQ via HID Report ID 7, RGB sample-rate indicator, in-line mic                                               |
| Persistence   | Save-to-Flash `0x19` → **user slot 7/8/9 only** (0–6/F0 are factory ROM, silently dropped); boot auto-restores slot 7 |

See `docs/specs/spacetouch-spv4040.md` for the full QFN40 pinout and
`docs/specs/snowsky-tiny-a.md` for the A-vs-B comparison matrix.

## Requirements and code layout

Linux only (hidraw / hidapi via libusb), Python 3.9+, any USB host.

| File                         | What lives there                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `snowsky_tiny_a/hidraw.py`   | OS transport (hidraw open, report ID 7 framing, retry, seq/chk)                   |
| `snowsky_tiny_a/protocol.py` | `ut` frame builder/parser, band codec, filter enums (`0x15`/`0x16`/`0x17`/`0x19`) |
| `snowsky_tiny_a/device.py`   | transaction layer + safety validation                                             |
| `snowsky_tiny_a/dsp.py`      | RBJ biquads, curve evaluation (mirrors web `MNe`)                                 |
| `snowsky_tiny_a/cli.py`      | argparse CLI                                                                      |
| `tools/reset_gain_zero.py`   | flat +0dB -> flash user slot 7 (persists)                                         |
| `tools/reset_to_zero.py`     | raw 0Hz 0dB -> flash user slot 7                                                  |
| `tools/dump_all_presets.py`  | dump every preset slot (diagnostic; proved factory ROM vs user flash)             |
| `tools/test_user_slot.py`    | automated write -> save -> replug -> persistence check                            |

## Roadmap

- [ ] LED: find the TINY A's real opcode (Android-app USBPcap or APK smali)
- [ ] UAC 1.0/2.0 toggle: Android-app-only opcode (same capture)
- [ ] USB capture interface restore (mic iface 3 missing from descriptors)
- [ ] PipeWire/ALSA integration helper
- [ ] TUI (on top of the CLI library layer)

Done already: HID transport (report 7 seq/chk + drain), 10-band PEQ read/write,
global gain, flash persistence to user slot 7 (proven across replug), volume
0..60, 60A/120B, balance [R,L], mic flag, preset import/export. Not working:
LED (opcode mismatch — needs Android-app capture), UAC toggle (Android-app-only).
Evidence for each lives in the [verification log](docs/verify/README.md).

For research work start at [REVERSING.md](REVERSING.md); the wire-level
reference is [PROTOCOL.md](PROTOCOL.md).
