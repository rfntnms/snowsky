# SnowSky TINY A (FiiO): device research

**Research date:** 2026-12-27 (Asia/Jakarta)<br>
**Scope:** device identity, transports and identifiers, official FiiO Control support, configurable features, macOS compatibility, limitations, and open-source implementations relevant to a local WebHID replacement for the FiiO Control web UI.

> **Validation note:** The read-only probe readings in this report were
> taken after the main validation session had switched the active preset.
> Follow-up work showed that the original curve is stored in **User 3
> (`162`)** and that preset `10` is the device's working-copy context after
> edits. The final app validation restored the original curve on User 3 and
> left the device there. Save verification on 1.3.0 then confirmed that `0x19`
> with payload `0xA0` commits User 1 across a physical replug; the original was
> restored and all three user slots matched after a second replug. A later pass
> verified **Save to flash** from the app itself and UAC switching: UAC 1.0
> re-enumerates as PID `0x0146`, UAC 2.0 returns as PID `0x0147`, and HID control
> remained available in both modes. A further pass verified preset-name writes
> and found that preset switches do not reload flash; a physical replug is
> needed to discard applied RAM changes. Details are in
> [`docs/live-validation.md`](../live-validation.md). This report's “no settings
> were changed” statement refers to its own read-only probes, not to the
> separate preset-switch test.

**Labels used below**

- **[Official]**: FiiO/SnowSky product pages, FAQ, quick-start guide, firmware thread, app changelog.
- **[Official web bundle]**: the current official FiiO Control web app JavaScript (implementation detail; not a published protocol spec).
- **[Local probe]**: measured on the TINY A that was physically attached to the test machine during this work (read-only HID queries; no settings were changed).
- **[Third-party OSS]**: reverse-engineered open-source projects; not FiiO/SnowSky statements.
- **[Inference]**: a conclusion drawn from the cited evidence, not directly stated by FiiO.

> **Key finding:** the TINY A is **not a Bluetooth device**. It is a USB-C wired DAC/headphone-amplifier dongle. There is no Bluetooth Classic, BLE, pairing, or advertised Bluetooth name. FiiO Control reaches it over **USB HID**, not Bluetooth. See [Transport](#2-transport-connection-and-pairing).

---

## 0. Summary

- **Identity:** SnowSky TINY A, a USB-C dongle DAC/headphone amp; SNOWSKY is a FiiO subsidiary brand. [Official product page](https://www.fiio.com/tiny)
- **Detect it as:** USB device **VID `0x2972` / PID `0x0147`** in UAC 2.0 (PID `0x0146` in UAC 1.0), manufacturer `FIIO`, product string **`SNOWSKY TINY A`**; HID interface 0 (usage page `0x0C`, usage `0x01`); CoreAudio output device **`SNOWSKY TINY A`**. [Local probe], [later UAC validation](../live-validation.md)
- **Control it over:** **HID report ID 7**, 64-byte reports (63-byte payload), frames starting `AA 0A` (set) / `BB 0B` (get), command byte, length, payload, CRC-8, terminator `EE`. The official web app uses exactly this channel; [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md) has the most detailed command table.
- **No Bluetooth:** do not implement Bluetooth scanning/pairing for TINY A; the Bluetooth commands in FiiO Control belong to other products.
- **Official control paths:** FiiO Control **Android app** (TINY A/B support added in v3.41; current v5.0.0) and the official **FiiO Control web app** at <https://fiiocontrol.fiio.com/> (WebHID, Chromium-based browsers only). The current web bundle explicitly includes `SNOWSKY TINY A`/`SNOWSKY TINY B`. [Official FAQ](https://www.fiio.com/TINY_faq) · [Android changelog](https://forum.fiio.com/note/showNoteContent.do?id=202105071628040377809&tid=17) · [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- **Web-vs-Android feature gap:** the current official web UI does **not** expose UAC switching for TINY A; the bundle has generic mic/LED components but this research did not visually verify whether TINY A reaches them, and FiiO's docs assign UAC/inline-control/RGB-off to the Android app. A custom HID controller can use the same command: the read-only probe confirmed `UAC_VERSION` returns `0x01`, and later live validation verified writes `[0]` and `[1]`. Switching re-enumerates as PID `0x0146` (UAC 1.0) or `0x0147` (UAC 2.0), with HID still present. See [§4](#4-what-fiio-control-can-configure).
- **macOS:** audio is driver-free; no driver needed. The web app requires Chrome/Edge/Opera (WebHID); Safari and Firefox do not support WebHID. Native HID access worked via hidapi on the test machine; macOS may require granting the host app **Input Monitoring** permission. See [§6](#6-macos-compatibility-and-native-control).
- **Firmware:** latest official TINY A firmware is **V1.3.0** (thread updated 2026-10-20). The attached unit read back bytes `01 03 00`, consistent with V1.3.0. No standalone macOS firmware updater was found; FiiO's guide says firmware updates via the Android app or the web app. [Official firmware thread](https://forum.fiio.com/note/showNoteContent.do?id=202603101718502593162)
- **Watch out for:** the official TINY page contains copy-pasted MAGE/MELODY paragraphs (dual ES9068AS DAC, 8 GB memory/TF card) that are not credible for a TINY dongle; the USB serial is `000000000000` on the test unit (do not use it as a unique ID); the web app's TINY firmware was temporarily delisted in Aug 2025. See [§8](#8-known-limitations-discrepancies-and-open-questions).

---

## 1. Product identity and variants

| Item | Finding | Evidence |
|---|---|---|
| Brand | **SNOWSKY**, described by FiiO as “a subsidiary brand of FIIO”; all products undergo FiiO QC and after-sales support. | [Official TINY page](https://www.fiio.com/tiny) |
| Model | **TINY A** (quick-start guide: “型号：Tiny A”; FiiO product string: “SNOWSKY TINY A”; FiiO Control enum: `SNOWSKY_TINY_A`). | [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js) |
| Category | USB-C dongle DAC and headphone amplifier; direct plug-in design; 3.5 mm output; in-line control support. | [Official TINY page](https://www.fiio.com/tiny), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf) |
| TINY B difference | TINY B has 3.5 mm + 4.4 mm outputs and **no charging port**; TINY A has 3.5 mm + **Type-C charging port**. TINY B's 4.4 mm output is internally unbalanced. | [Official TINY page](https://www.fiio.com/tiny), [Official comparison image](https://nwzimg.wezhan.net/contents/sitefiles3600/18000638/images/11640512.png) |
| Advertised audio | PCM up to 384 kHz/32-bit and DSD256; 10-band PEQ; Hi-Res Audio certified. | [Official TINY page](https://www.fiio.com/tiny), [Official FAQ #10](https://www.fiio.com/newsinfo/1097144.html) |
| USB identity | VID `0x2972` (10610), PID `0x0147` (327), bcdDevice `0x0130` (304), bcdUSB 2.00, manufacturer `FIIO`, product `SNOWSKY TINY A`, serial `000000000000`. | [Local probe: ioreg](<../../research-artifacts/ioreg_iousb_full.txt>), [hidutil output](<../../research-artifacts/hid_readonly_queries.txt>) |
| TINY B USB ID | Reported by third-party OSS as `2972:0148`; not verified on a TINY B in this research. | [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss) |
| FiiO Control model ID | TINY A = `115`, TINY B = `117` (internal IDs in the official web bundle). | [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [excerpt](<../../research-artifacts/webapp/tinya_bundle_excerpts.md>) |

### TINY A vs TINY B (official comparison table)

The FiiO FAQ “TINY A/B comparisons” embeds this table image: [nwzimg.wezhan.net/.../11640512.png](https://nwzimg.wezhan.net/contents/sitefiles3600/18000638/images/11640512.png). OCR of the image gives:

| Spec | TINY A | TINY B |
|---|---|---|
| Connector | 3.5 mm + Type-C | 3.5 mm + 4.4 mm |
| In-line control & microphone | Supported | Supported |
| Output power | 45 mW @ 16 Ω | 4.4 mm: 68 mW @ 16 Ω; 3.5 mm: 45 mW @ 16 Ω |
| Noise floor | 5.5 µV | 3.5 mm: 5.5 µV; 4.4 mm: 10 µV |
| SNR | 105 dB | 3.5 mm: 105 dB; 4.4 mm: 100 dB |
| Charging | Supported (compatible with fast charging) | Not supported |

### Important: the TINY product page has copy-paste contamination

The official TINY page includes these two paragraphs, which are **not plausible for the TINY dongle**:

- “two DAC chips ES9068AS handle the left and right channels respectively…”
- “Built-in 8GB memory, support 256GB external TF card storage…”

The **same paragraphs appear verbatim on FiiO's MAGE and MELODY product pages** ([MAGE](https://www.fiio.com/MAGE), [MELODY](https://www.fiio.com/melody)). The TINY is a USB dongle with no memory-card slot, and the official comparison table gives 105 dB SNR (consistent with a single-chip SPV4040-class DSP, not a dual-ES9068AS spec). The third-party teardown identifies the SoC as a **SpaceTouch SPV4040** with an integrated DAC and 105 dB SNR. **[Inference]** The 105 dB figure is consistent with that class of integrated DAC, not a dual-ES9068AS design. **Do not rely on the TINY page's DAC-chip or 8 GB/TF-card claims.** The official, uncontaminated TINY specs are PCM 384 kHz/32-bit, DSD256, 10-band PEQ, and the comparison-table figures above. [Official TINY page](https://www.fiio.com/tiny) · [MAGE page](https://www.fiio.com/MAGE) · [MELODY page](https://www.fiio.com/melody) · [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss)

---

## 2. Transport, connection, and pairing

### USB (the only host transport)

- **USB-C male plug** on the dongle; connects directly to a phone/tablet/computer with a Type-C port. Some phones require manually enabling OTG. [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf), [Official FAQ #3](https://www.fiio.com/newsinfo/1097135.html)
- **Composite USB device:** one HID control interface (interface 0) plus a USB Audio Class 2.0 audio function (Audio Control interface 1, Audio Streaming OUT interface 2). [Local probe: ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)
- **UAC2.0 by default; UAC1.0 switchable.** UAC1.0 is intended for devices such as Switch/PS5; the official FAQ says to set UAC1.0 in the FIIO Control app. [Official TINY page](https://www.fiio.com/tiny), [Official FAQ #6](https://www.fiio.com/newsinfo/1097138.html)
- **Bus-powered** from USB; TINY A can be charged simultaneously through its separate Type-C charging port (max 20 V/2 A per the quick-start guide; charging current can deviate depending on the phone charging protocol). [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
- **Windows:** driver-free on Windows 10+; optional FIIO USB driver for ASIO and DSD Native256. **macOS:** driver-free. [Official FAQ #4](https://www.fiio.com/newsinfo/1097136.html), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)

### Bluetooth Classic / BLE

**None.** There is no Bluetooth radio or Bluetooth interface in the TINY A:

- FiiO's connectivity documentation describes only USB Type-C, 3.5 mm output, and (on A) the Type-C charging port. [Official TINY page](https://www.fiio.com/tiny), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
- The attached unit enumerates only USB interfaces (HID + USB Audio); no Bluetooth controller/service appears for it. [Local probe: ioreg](<../../research-artifacts/ioreg_iousb_full.txt>), [system_profiler audio](<../../research-artifacts/sp_audio.json>)
- The official web app connects to it through `navigator.hid` (WebHID), not Web Bluetooth. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)

**Advertised Bluetooth names/identifiers:** **none.** No Bluetooth name, address, pairing mode, or LE service is advertised for the TINY A. The only names/identifiers are USB/HID/CoreAudio strings listed in [§3](#3-identifiers-and-detection).

### Pairing

The TINY A **does not pair**. It enumerates as a USB composite device when plugged in. On Android, enable USB OTG if needed; on macOS it appears immediately. The browser's WebHID device chooser is a permission grant, not Bluetooth pairing. [Official FAQ #3](https://www.fiio.com/newsinfo/1097135.html), [Official FAQ #4](https://www.fiio.com/newsinfo/1097136.html), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)

### Wired output

- **TINY A:** 3.5 mm headphone jack; supports in-line control and recording (enable/disable in FIIO Control app). [Official TINY page](https://www.fiio.com/tiny), [Official FAQ #5](https://www.fiio.com/newsinfo/1097137.html)
- **TINY B:** 3.5 mm and 4.4 mm outputs; 4.4 mm is internally unbalanced. [Official TINY page](https://www.fiio.com/tiny)

---

## 3. Identifiers and detection

### USB / HID / audio (measured on the test machine)

| Layer | Value | Source |
|---|---|---|
| USB VID | `0x2972` (10610) | [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>), [hidutil](<../../research-artifacts/hid_readonly_queries.txt>) |
| USB PID | `0x0147` (327) | same |
| bcdDevice | `0x0130` (304) | same |
| Manufacturer string | `FIIO` | same |
| Product string | `SNOWSKY TINY A` | same |
| Serial string | `000000000000` (not unique) | same |
| Device class | `0xEF` / subclass `0x02` / protocol `0x01` (IAD composite) | same |
| Link speed | 480 Mbps (USB 2.0 high-speed link reported) | [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>) |
| HID interface | Interface 0, class 3, subclass 0, protocol 0, 2 endpoints | [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>) |
| HID primary usage | Usage page `0x0C` (Consumer), usage `0x01` | [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>), [hidutil](<../../research-artifacts/hid_readonly_queries.txt>) |
| HID report IDs | `3` (consumer control), `0x4B` (75, vendor), `0x07` (7, vendor; **active control channel**) | [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md) |
| HID report size | Max input 64 bytes, max output 64 bytes; vendor reports carry 63-byte payloads | [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>) |
| CoreAudio name | `SNOWSKY TINY A`, manufacturer `FIIO`, transport USB, 2 output channels, 48 kHz, default output | [Local system_profiler](<../../research-artifacts/sp_audio.json>) |

**HID report descriptor (hex, from ioreg):**

```
050c0901a1018503150025037501950209e909ea8102950409cd09cf09b509b6810295028101
0601ff854b7508953f09018103953f0902910285077508953f09038103953f09049102c0
```

Decoded summary: a Consumer Control application collection (report ID 3: volume increment/decrement, play/pause, mute, next/previous track) followed by vendor-defined Usage Page `0xFF01` collections: report ID `0x4B` with 63-byte IN/OUT, and report ID `0x07` with 63-byte IN/OUT. macOS reports both vendor input and output reports as 64 bytes including the report ID. [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)

### FiiO Control's own identifiers

- Product label/enum: `SNOWSKY TINY A` (`SNOWSKY_TINY_A`); TINY B = `SNOWSKY_TINY B`. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- Compatibility-list entry: `{productName:"SNOWSKY TINY A", connectType:0}`; `connectType 0` = HID. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- Internal model/device-type IDs: TINY A `115`, TINY B `117`. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- WebHID filter: the bundle's vendor filter list starts with `{vendorId:10610}`; after the user selects the HID device, the app matches the product name. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- Report-ID helper: `pp = productName => ({FIIO KA17:1, JadeAudio JA11:2, USB20:0}[productName] ?? 7)`; TINY A/B fall through to **report ID 7**. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)

### USB interface layout on the test unit vs third-party report

On the test unit, macOS enumerated **three** interfaces:

| Interface | Class | Subclass | Protocol | Endpoints | Role |
|---|---|---|---|---|---|
| 0 | 3 (HID) | 0 | 0 | 2 | Vendor HID control + consumer controls |
| 1 | 1 (Audio) | 1 | 32 (UAC2) | 0 | Audio Control |
| 2 | 1 (Audio) | 2 | 32 (UAC2) | 1 | Audio Streaming OUT (playback; alt setting 1 active) |

[Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)

The third-party OSS report describes **four** interfaces on its unit, adding interface 3 (Audio Streaming IN, microphone capture, 1-channel PCM 16-bit / 2-channel 24-bit). [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md) **Open question:** whether interface 3 is absent in this firmware/revision, hidden while inline control is in a particular state, or a difference between test units. macOS's `system_profiler` also showed the TINY A as output-only (no input channels) on this unit. [Local system_profiler](<../../research-artifacts/sp_audio.json>)

---

## 4. What FiiO Control can configure

### Official support matrix (documented)

| Feature | Android app | Web app | Device/firmware | Evidence |
|---|---|---|---|---|
| EQ preset selection (7 built-in: Jazz, Pop, Rock, Dance, R&B, Classical, Hip-Hop) | Yes | Yes | Yes | [Official FAQ #7](https://www.fiio.com/newsinfo/1097140.html), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js) |
| 3 user-custom PEQ presets, 10 bands, frequency/gain/Q | Yes | Yes | Yes | [Official FAQ #7](https://www.fiio.com/newsinfo/1097140.html), [Official TINY page](https://www.fiio.com/tiny) |
| PEQ on/off (“Close EQ” / preset `240`) | Yes | Yes (bundle option `closeEq` = 240) | Yes | [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md) |
| Global gain / preamp (−12 … +12 dB) | Yes (PEQ editor) | Yes (bundle gain range) | Yes | [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [FiiO PEQ instructions PDF](https://fiio-file.fiio.net/70%E4%B8%8A%E4%BC%A0%E7%9A%84%E6%96%87%E4%BB%B6/PEQ%20Settings%20Instructions%20for%20FiiO%20Portable%20DAC%26AMP.pdf) |
| Volume (step-based; fine adjustment in app) | Yes | Yes (volume command; readback 60 on test unit) | Yes | [Official FAQ #12](https://www.fiio.com/newsinfo/1097147.html), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>) |
| UAC1.0 / UAC2.0 switching | **Yes**: FAQ explicitly says set UAC1.0 in the FIIO Control app | **Not exposed for TINY A in the current web UI** (see below) | Yes: `0x20` GET returned `0x01`; writes `[0]`/`[1]` verified on 1.3.0. UAC 1.0 uses PID `0x0146`, UAC 2.0 PID `0x0147`; HID remains available | [Official FAQ #6](https://www.fiio.com/newsinfo/1097138.html), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [live validation](../live-validation.md) |
| In-line control / microphone enable-disable | **Yes**: FAQ says via FIIO Control app | **Not documented for TINY A; official docs say Android app.** Generic web mic component exists; TINY A reachability not visually verified | Yes: `MIC_SWITCH` GET returned `0x01` (on) | [Official FAQ #5](https://www.fiio.com/newsinfo/1097137.html), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>) |
| RGB indicator off | **Yes**: product page/quick start say Android app only | **Not documented for TINY A; official docs say Android app.** Generic web LED slider exists (0–10); TINY A reachability not visually verified | Yes: `LED_LIGHT` GET returned `0x01` (on) | [Official TINY page](https://www.fiio.com/tiny), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>) |
| Firmware update | Yes | Yes (quick start says app or web; current bundle includes TINY A/B in firmware group) | Latest TINY A V1.3.0 | [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf), [Official firmware thread](https://forum.fiio.com/note/showNoteContent.do?id=202603101718502593162) |
| DAC digital filter mode | Not documented for TINY A | Not documented; bundle has a generic `FILTER_MODE` command, but TINY A read returned no data | Unclear / likely not supported on TINY A | [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md) |

### PEQ specifics

- **10 bands.** Official FAQ: “10 adjustable frequency bands”; the official web app's TINY A/B EQ option table lists 7 factory presets, `USER1`–`USER3`, and `closeEq`. The test unit's `PEQ_COUNT` read returned `0x0A` (10). [Official FAQ #7](https://www.fiio.com/newsinfo/1097140.html), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>)
- **Preset values in the web app:** Jazz `0`, Pop `1`, Rock `2`, Dance `3`, R&B `4`, Classical `5`, Hip-Hop `6`; USER1 `160`, USER2 `161`, USER3 `162`; close EQ `240`. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- **Gain:** global preamp range for TINY A/B in the web bundle is `min -12`, `max +12` dB. The generic FiiO PEQ instructions also state global gain −12 … +12 dB. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [FiiO PEQ instructions PDF](https://fiio-file.fiio.net/70%E4%B8%8A%E4%BC%A0%E7%9A%84%E6%96%87%E4%BB%B6/PEQ%20Settings%20Instructions%20for%20FiiO%20Portable%20DAC%26AMP.pdf)
- **Frequency:** generic FiiO PEQ instructions state 20–20,000 Hz; the third-party macOS CLI validates 20–20,000 Hz. The TINY FAQ only says 10 bands. [FiiO PEQ instructions PDF](https://fiio-file.fiio.net/70%E4%B8%8A%E4%BC%A0%E7%9A%84%E6%96%87%E4%BB%B6/PEQ%20Settings%20Instructions%20for%20FiiO%20Portable%20DAC%26AMP.pdf), [Third-party OSS](https://github.com/uvish/snowsky-peq-loader)
- **Q:** the current web bundle's default Q range for devices without an override (including TINY A/B) is **0.25–8**. The third-party OSS reports the hardware accepts **0.1–10** and uses that range. The official TINY FAQ does not state a Q range. Treat 0.25–8 as the official web UI's limit and 0.1–10 as the third-party-tested hardware range. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS](https://github.com/uvish/snowsky-peq-loader)
- **Filter types:** the web bundle's default set (TINY A/B have no override) is `PEAK`, `LOW_SHELF`, `HIGH_SHELF`, `BAND_PASS`, `LOW_PASS`, `HIGH_PASS`, `ALL_PASS`. FiiO's generic PEQ instructions list the same seven types (Peak, Low Shelf, High Shelf, Bandpass, Lowpass, Highpass, Allpass). The TINY FAQ itself only mentions frequency, gain, and Q. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [FiiO PEQ instructions PDF](https://fiio-file.fiio.net/70%E4%B8%8A%E4%BC%A0%E7%9A%84%E6%96%87%E4%BB%B6/PEQ%20Settings%20Instructions%20for%20FiiO%20Portable%20DAC%26AMP.pdf)
- **EQ reduces volume:** FiiO says enabling EQ automatically reduces internal gain to prevent distortion; slightly lower volume is normal. [Official FAQ #9](https://www.fiio.com/newsinfo/1097142.html)
- **Persistence / user slots:** official FAQ says there are three user-customizable PEQ presets. The third-party OSS reports that factory slots 0–6/F0 are ROM (writes silently discarded) and user flash slots are **7/8/9** on firmware 1.00, with save-to-flash command `0x19`; it reports persistence across replug. The official web app and the macOS CLI `fiiopeq` use preset selection values **160/161/162** for USER1–3 and send the save command with that value. **Save verification on this unit's firmware 1.3.0 resolved the discrepancy for 1.3.0:** `0x19` with payload `0xA0` committed User 1 and survived a physical replug; the original was restored and all three slots matched after a second replug. Treat `160–162` as the 1.3.0 user slots and `7–9` as the older 1.00 mapping. [Official FAQ #7](https://www.fiio.com/newsinfo/1097140.html), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md), [fiiopeq](https://github.com/uvish/snowsky-peq-loader)

### UAC switching: official docs vs current web implementation

- FiiO's FAQ explicitly says TINY A/B supports UAC1.0/UAC2.0 switching and instructs users to set UAC1.0 **in the FIIO Control app**. [Official FAQ #6](https://www.fiio.com/newsinfo/1097138.html)
- The official TINY product page says the Android app **or the web on PCs** can “change the UAC protocol version.” [Official TINY page](https://www.fiio.com/tiny)
- **But the current official web bundle does not render a UAC control for TINY A.** The web app's UAC component is gated to devices for which `SFe(productName)` returns `"repair"` or `"connection"` (KG13, JK13, TS13), and `getUacVersionByCtrl()` requires a device-specific adapter; TINY A/B have no adapter in the adapter-selection switch. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [excerpt](<../../research-artifacts/webapp/tinya_bundle_excerpts.md>)
- **Read-only probe:** HID command `0x20` (`UAC_VERSION`) returned payload `0x01` on the test unit, so the firmware answers the UAC-version query. Setting it to 0/1 was not tested during that read-only probe. [Local probe](<../../research-artifacts/hid_readonly_queries.txt>)
- **Later write validation:** on firmware `1.3.0`, `SET 0x20 [0]` re-enumerated the dongle as USB full-speed PID `0x0146` (UAC 1.0), and HID control remained available. `SET 0x20 [1]` over PID `0x0146` returned it to USB high-speed PID `0x0147` (UAC 2.0). Firmware, volume, preset, and band reads worked in both modes, and all three user presets still matched the pre-test backup afterward. [Live validation](../live-validation.md)
- **Conclusion:** for a Mac-native or custom WebHID controller, UAC switching is implemented via command `0x20` with a one-byte payload (`0` = UAC1.0, `1` = UAC2.0). The official web UI still hides the control for TINY A, and the FiiO Android app remains the documented recovery path. [Inference], [live validation](../live-validation.md)

### In-line control and RGB off

- FiiO says in-line control and recording are supported; enable/disable in the FIIO Control app. On a computer with FIIO's USB driver, 4-pole headsets with in-line control may not work until in-line control is disabled (via the Android app) or the driver is uninstalled. [Official FAQ #5](https://www.fiio.com/newsinfo/1097137.html), [Official FAQ #8](https://www.fiio.com/newsinfo/1097141.html)
- iPhone/iOS does not support in-line microphone calling; on other platforms, make sure the in-line control switch in the FIIO Control app is on. [Official FAQ #11](https://www.fiio.com/newsinfo/1097145.html)
- RGB indicator off is explicitly “via the FIIO Control app on Android devices.” [Official TINY page](https://www.fiio.com/tiny), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
- The current web bundle's adapter switch has no TINY A/B case, so UAC has no TINY path. The bundle does contain generic `SimpleAudioBox`/`SimpleLedLightBox` components (mic switch, LED light 0–10 slider) with default audio-feature flags true for devices not in a per-model override table; this research did **not** visually verify whether the TINY A's page reaches those components. A native controller can read `MIC_SWITCH` (`0x12`) and `LED_LIGHT` (`0x06`) (both returned `0x01` on the test unit); writes were not tested. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>)

### Volume

- “TINY A/B features step-based volume control. You can adjust the volume directly on your phone or fine-tune it through the FIIO Control App.” [Official FAQ #12](https://www.fiio.com/newsinfo/1097147.html)
- Test unit `VOL_OUTPUT` (`0x02`) read back `0x3C` = 60. The third-party OSS reports volume range 0–60 (and a separate max-volume mode 60A/120B). [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)
- In Exclusive USB Audio Access mode, volume control may be unavailable on some devices; set a safe volume before listening. [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)

### DSD and exclusive mode

- DSD playback requires Exclusive USB Audio Access Mode. **DoP supports up to DSD128; Native supports up to DSD256.** Check the player's settings. [Official FAQ #10](https://www.fiio.com/newsinfo/1097144.html)
- On Windows, FIIO's USB driver enables ASIO and DSD Native256. macOS is driver-free; FiiO does not document a macOS native-DSD path in these TINY pages. [Official FAQ #4](https://www.fiio.com/newsinfo/1097136.html), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
- Huawei phones may not support exclusive playback because TINY A/B uses synchronous USB transmission while some Huawei phones require asynchronous transmission for exclusive mode; FiiO says other brands do not have this issue. [Official FAQ #14](https://www.fiio.com/newsinfo/1097151.html)

### Firmware update

- FiiO's quick-start guide says the device supports the **FIIO Control APP** for firmware updates and partial function settings, and can also be connected to a computer for firmware updates/partial settings at **<https://fiiocontrol.fiio.com>**. [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
- The current web bundle includes TINY A/B in the `SPV40V2` firmware platform group and in the compatibility list. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- The web app changelog shows TINY support/firmware history: adapted TINY A/B on 2025-07-29; temporarily removed from the production compatibility list on 2025-07-30; added Tiny A & B upgrade firmware on 2025-07-31; temporarily delisted Tiny firmware on 2025-08-04. The current bundle (v4.5.5, 2026-12-17) still lists TINY A/B. **Runtime availability of the web updater for TINY A was not verified** because the firmware API requires an encrypted `cipherSign` parameter (plain request returns HTTP 500 “参数【cipherSign】解析异常”). [Web app CHANGELOG](https://fiiocontrol.fiio.com/static/js/CHANGELOG-O5ouNiqt.js), [saved changelog](<../../research-artifacts/webapp/chunks/CHANGELOG.txt>)
- The official forum thread is current and lists downloadable TINY A/B firmware (see [§5](#5-firmware-and-release-notes)). [Official firmware thread](https://forum.fiio.com/note/showNoteContent.do?id=202603101718502593162)

### Not documented for TINY A / not applicable

- DAC digital filter (“Filter Mode”): generic protocol command exists; TINY A read did not return data in this probe; third-party OSS reports ACK-only. Do not assume it is usable. [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)
- Channel balance, factory reset, preset renaming: present in the web app's generic HID command set; not mentioned in the TINY FAQ. Third-party OSS reports balance and factory-reset recovery as usable. Treat as extra, verify before relying on them. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/README.md)
- Bluetooth name/multipoint/codecs, LE Audio, screen orientation, 7.1 channel/room EQ, mic voice changer, etc.: commands exist in FiiO Control for other devices but are not TINY A features. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Official TINY page](https://www.fiio.com/tiny)

---

## 5. Firmware and release notes

Official thread: **“TINY-Firmware download link”**, <https://forum.fiio.com/note/showNoteContent.do?id=202603101718502593162> (fetched 2026-12-27; page says updated 2026-10-20). It lists:

| Thread update | TINY A | TINY B | Changes (translated) |
|---|---|---|---|
| 2026-10-20 | **V1.3.0** | V1.4.0 | Fixed microphone not working properly when using PlayStation 5 in UAC 1.0 mode. |
| 2026-04-10 | V1.2.0 | V1.3.0 | Fixed relatively low output volume at maximum level; fixed EQ frequency-response curve deviating from target; other system optimizations. |
| 2026-03-10 | V1.1.0 | V1.2.0 | Fixed popping sound when setting high shelf in custom EQ. |

- **TINY A V1.3.0 download:** <https://fiio-firmware.fiio.net/TinyAB/TINY%20A%20V1.3.0.zip>
- **TINY B V1.4.0 download:** <https://fiio-firmware.fiio.net/TinyAB/TINY%20B%20V1.4.0.zip>
- Older links on the same page: TINY A V1.2.0 / V1.1.0 zips and TINY B V1.3.0 / V1.2.0 zips. [Official firmware thread](https://forum.fiio.com/note/showNoteContent.do?id=202603101718502593162)
- The attached unit returned firmware-version bytes **`01 03 00`** from HID command `0x0B`; interpreting the bytes as dot-separated decimal (the convention used by third-party `fiioctl`) gives **1.3.0**, matching the latest official TINY A release. FiiO does not publish the byte-encoding in the TINY docs. [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [fiioctl proto.py](https://github.com/ethanbarclay/fiioctl/blob/main/fiioctl/proto.py)
- The TINY A V1.3.0 zip response advertised **130,753,088 bytes**; the download used for this research timed out at ~39 MB, so the zip contents/update instructions were not inspected. The official firmware thread is the source for version/changelog above. [Access note](#10-sources-access-notes-and-artifacts)
- No standalone macOS firmware-update app was found in FiiO's TINY materials; the documented desktop path is the FiiO Control web app in a Chromium browser, or the Android app. [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf), [Official FAQ #2](https://www.fiio.com/newsinfo/1097134.html)

---

## 6. macOS compatibility and native control

### Audio (driver-free)

- FiiO: “The Mac computer runs driver-free. If the computer features a Type-C port, directly connect them. Select SNOWSKY TINY A/B as the output device on your computer.” If the Mac has only USB-A, use a USB-A to Type-C adapter (sold separately). [Official FAQ #4](https://www.fiio.com/newsinfo/1097136.html)
- On the test machine (macOS 27.2.1, arm64), the TINY A appeared as a CoreAudio USB output device named **`SNOWSKY TINY A`**, manufacturer FIIO, 2 output channels, 48 kHz current sample rate, and it was the default output device. No driver was installed. [Local system_profiler](<../../research-artifacts/sp_audio.json>), [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)
- No audio-input channels were listed for the TINY A on this unit, consistent with the absence of USB Audio Streaming IN interface 3. [Local system_profiler](<../../research-artifacts/sp_audio.json>), [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)

### Control via the official web app

- The official web app is **<https://fiiocontrol.fiio.com/>**; its current bundle includes TINY A/B. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
- It uses **WebHID** (`navigator.hid.requestDevice`) and therefore needs a **secure context (HTTPS) and a Chromium-based browser**. Can I Use's current data: Chrome, Edge, Opera = supported; Firefox, Safari, iOS Safari = not supported. MDN marks WebHID as “Limited availability” / experimental, not Baseline. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [caniuse WebHID](https://caniuse.com/webhid), [MDN WebHID](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API)
- Practical macOS consequence: **use Chrome/Edge/Opera** for FiiO Control web. Safari and Firefox cannot drive the TINY A. [Inference from caniuse/MDN and the bundle]
- The web app's product page/marketing and quick-start guide advertise web control for TINY A/B; the FAQ's “only available on Android” is most naturally read as referring to the native FiiO Control app (the iOS app cannot configure TINY). **[Inference]** [Official TINY page](https://www.fiio.com/tiny), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf), [Official FAQ #2](https://www.fiio.com/newsinfo/1097134.html)
- The generic FiiO PEQ instructions PDF lists only KA17, KA15, JA11, BTR13, BTR17, K15 as web-PEQ-capable and does not list TINY; the TINY-specific FAQ/product page and the current bundle do, so treat the PDF as incomplete/outdated for TINY. [FiiO PEQ instructions PDF](https://fiio-file.fiio.net/70%E4%B8%8A%E4%BC%A0%E7%9A%84%E6%96%87%E4%BB%B6/PEQ%20Settings%20Instructions%20for%20FiiO%20Portable%20DAC%26AMP.pdf)

### Native macOS HID control

- **hidapi works on macOS.** The test machine enumerated the device with `hid.enumerate(0x2972, 0x0147)` and opened it without a driver; read-only HID queries succeeded. [Local probe](<../../research-artifacts/hid_readonly_queries.txt>)
- A native controller should open the HID interface (interface 0) and use **report ID 7**; the audio path remains CoreAudio. This is the same separation the official web app uses. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)
- **Input Monitoring:** the macOS CLI `fiiopeq` documents that if macOS blocks access, the terminal must be allowed under System Settings → Privacy & Security → Input Monitoring. On the test machine hidapi access worked; other hosts may need that grant. [fiiopeq README](https://github.com/uvish/snowsky-peq-loader)
- **Serial is all zeros:** `000000000000`. Do not use the USB serial number as a unique device identifier; use the HID path/location ID or a user-assigned label if multiple dongles may be attached. [Local probe: ioreg](<../../research-artifacts/ioreg_iousb_full.txt>), [hidapi enumeration](<../../research-artifacts/hid_readonly_queries.txt>)

### macOS limitations summary

- Official **iOS** app cannot configure TINY A/B; configure on Android and the saved PEQ takes effect on iPhone. There is no evidence of an iOS app configuring TINY. On macOS, use the web app or a native HID app. [Official FAQ #2](https://www.fiio.com/newsinfo/1097134.html), [Official FAQ #7](https://www.fiio.com/newsinfo/1097140.html)
- In-line microphone calling is not supported on iPhone/iOS; the test machine also showed no capture input for the TINY A. [Official FAQ #11](https://www.fiio.com/newsinfo/1097145.html), [Local system_profiler](<../../research-artifacts/sp_audio.json>)
- Exclusive-mode volume may be unavailable on some devices; set volume before switching. [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
- DSD: DoP ≤ DSD128, Native ≤ DSD256, exclusive mode required; macOS native-DSD behavior is not documented by FiiO. [Official FAQ #10](https://www.fiio.com/newsinfo/1097144.html)
- No native FiiO Control macOS app was found; the official desktop path is the web app. [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf), [Official FAQ #2](https://www.fiio.com/newsinfo/1097134.html)

---

## 7. Protocol notes for a Mac implementation

> These notes combine the official web bundle (command numbers, framing, preset/gain tables) with the third-party OSS live captures. The OSS work is not official; verify writes on your unit.

### Transport and framing

- **HID report ID 7**, 64-byte interrupt reports; payload is 63 bytes. [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md), [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)
- Web app builder (`$e` in the bundle): `[head, start, seq_hi, seq_lo, cmd, len, ...payload, crc8, 0xEE]`, zero-padded to 63 bytes. `head/start` = `0xAA/0x0A` for set, `0xBB/0x0B` for get. `seq` is a 16-bit counter. CRC-8 is the table-driven variant used by the bundle (table `EMe`). [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [excerpt](<../../research-artifacts/webapp/tinya_bundle_excerpts.md>)
- Replies normally come back as `BB 0B` for reads and `AA 0A` for writes, with a device sequence number and checksum. Some commands (e.g., save, volume-max, LED, filter) answer with a short **notification** `00 EE <counter> <seq>` instead of a data frame. The web app's listener matches on command byte; expect asynchronous/queued notifications and don't assume the next report is the reply to the command you just sent. [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>)
- Timeouts in the web app are ~2 s per request (8 s TTL in one transport class; 20 s for full 10-band read). The OSS uses 2–3 s per request. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)

### Command IDs observed in the official bundle / verified by OSS

The bundle's command enum includes many commands for other products. The TINY-relevant ones (with the OSS's live-verified meanings) include:

| Cmd (dec) | Hex | Meaning | TINY A status |
|---|---|---|---|
| 11 | `0x0B` | Get firmware version | Read returns version bytes; test unit `01 03 00` |
| 21 | `0x15` | Get/set one PEQ band (payload 8 bytes: index, gain×10 signed 2B, freq 2B, Q×100 2B, filter type) | Read verified on test unit; OSS verified write |
| 22 | `0x16` | Get/set EQ preset slot | Read verified (returned `0x0A` on the test unit; interpretation open); OSS verified set |
| 23 | `0x17` | Get/set global gain (2-byte signed ×10 dB) | Read verified (`0.0 dB` on the test unit); OSS verified write |
| 24 | `0x18` | Get band count (reply `0x0A` = 10) | Read verified |
| 25 | `0x19` | Save EQ to flash (slot byte) | Verified on live 1.3.0 with payload `0xA0`; official web app sends current preset value |
| 26 | `0x1A` | Get/set EQ switch | OSS reports write-only/notification on TINY; read inconclusive on the test unit |
| 27 | `0x1B` | Reset PEQ to flat | Short ACK; one live probe left the User 1 working copy unchanged. Not a reload path |
| 1 | `0x01` | Set volume max mode (60/120) | Write-only/notification on TINY per OSS; not tested on the test unit |
| 2 | `0x02` | Get/set volume (0–60) | Read verified (`60` on the test unit); OSS verified |
| 4 | `0x04` | DAC digital filter | Read returned no data on the test unit; OSS reports ACK-only |
| 6 | `0x06` | LED light on/off (one byte) | Read verified (`1` on the test unit); OSS says LED writes did not visibly change on TINY |
| 7 | `0x07` | Channel balance (2 bytes; OSS says wire order `[RIGHT, LEFT]`) | Read verified (`0,0` on the test unit); OSS verified write |
| 16 | `0x10` | Screen orientation (not UAC) | No-op on screenless TINY; OSS notes it is not UAC |
| 18 | `0x12` | In-line mic switch (1=on, 0=off) | Read verified (`1` on the test unit); OSS verified write (DSP mute, not USB capture gate) |
| 32 | `0x20` | UAC version (0=UAC1.0, 1=UAC2.0) | Read verified (`1` on the test unit); writes verified on 1.3.0, with re-enumeration to PID `0x0146`/`0x0147` |
| 33 | `0x21` | Reset to factory | In bundle; OSS reports recovery path; not tested on the test unit |
| 48 | `0x30` | Preset name read/write | Verified: preset ID plus up to eight ASCII word characters; readback and replug persistence passed |
| 51 | `0x33` | LED config (6 bytes: index, brightness, RGB, mode) | OSS says frames accepted but no visible LED change on TINY A |

Sources: [Official web bundle command enum](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js) (also saved in [excerpt](<../../research-artifacts/webapp/tinya_bundle_excerpts.md>)), [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md), [Local probe](<../../research-artifacts/hid_readonly_queries.txt>).

### PEQ band payload encoding

From the OSS's live captures and the official bundle's codecs:

- 8-byte payload: `[index, gain_hi, gain_lo, freq_hi, freq_lo, q_hi, q_lo, filter_type]`.
- Gain is signed 16-bit big-endian ×10 dB (e.g., +3.5 dB → `0x0023`).
- Frequency is unsigned 16-bit big-endian Hz (20–20,000).
- Q is unsigned 16-bit big-endian ×100 (e.g., Q 0.70 → `0x0046`).
- Filter type: `0` PEAK, `1` LOW_SHELF, `2` HIGH_SHELF, `3` BAND_PASS, `4` LOW_PASS, `5` HIGH_PASS, `6` ALL_PASS.
- Global gain payload: signed 16-bit big-endian ×10 dB.
- Preset payload: one byte (or variable-length integer) preset value; selection values in the official web app: 0–6, 160–162, 240.
- Save command: `0x19` with a one-byte slot/preset value; on 1.3.0 the user slots are 160–162 and save with `0xA0` was verified. Older 1.00 firmware used 7–9.

[Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [fiiopeq](https://github.com/uvish/snowsky-peq-loader)

### Security / access

- No authentication or unlock handshake was needed for read-only HID access in this probe. The OSS reports **no auth or signing on the HID channel**: any process that can open the HID interface (or any WebHID page the user grants) can reprogram the PEQ. Treat the dongle as a local trusted USB peripheral. [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)
- macOS may require Input Monitoring permission for the host app; browser WebHID requires a user gesture/permission chooser. [fiiopeq README](https://github.com/uvish/snowsky-peq-loader), [MDN WebHID](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API)

### Reference implementations (all third-party, not FiiO)

| Project | License | Platform | TINY A/B support | What it gives you |
|---|---|---|---|---|
| [w0palphotos/snowsky-tiny-a-oss](https://github.com/w0palphotos/snowsky-tiny-a-oss) | MIT | Linux (`hidraw`) | **Yes, explicit** (2972:0147/0148) | Most detailed protocol notes, PEQ/gain/presets/volume/balance/mic, flash-save semantics, USBPcap evidence, verification logs. Best protocol reference; port the transport to hidapi/IOHIDManager for macOS. |
| [uvish/snowsky-peq-loader](https://github.com/uvish/snowsky-peq-loader) (`fiiopeq`) | MIT | **macOS** (hidapi) | **Yes, explicit** (SNOWSKY TINY A/B) | Simple CLI to load/unload/reset AutoEq-style PEQ into USER1–3; documents macOS Input Monitoring permission. Good starting point for a Mac PEQ app. |
| [ethanbarclay/fiioctl](https://github.com/ethanbarclay/fiioctl) | MIT | Linux/macOS/Windows (hidapi) | Generic FiiO HID; registry does **not** list TINY A explicitly | Cross-platform CLI/TUI for FiiO HID DACs (PEQ, volume, filter, AutoEq). Useful code for HID transport/framing; verify TINY-specific behavior before relying on it. |
| [adithyasource/fiiocontrol-oss](https://github.com/adithyasource/fiiocontrol-oss) | Unlicense | Web (WebHID) | No (currently JA11 and BTR17 only) | Independent reimplementation of the FiiO Control web UI; useful architecture reference but not TINY-ready. |
| [cscs54cs/devicePEQ](https://github.com/cscs54cs/devicePEQ) | 0BSD | Web (WebHID/Web Serial/Web Bluetooth) | Not confirmed for TINY | Protocol source cited by `fiiopeq`; browser-oriented device control project. |

**Recommendation for a Mac-native replacement:** start from `fiiopeq`'s macOS hidapi transport for the minimal PEQ loader, and use `snowsky-tiny-a-oss`'s `PROTOCOL.md` for the fuller command set and verification notes. Neither is official; test writes on your own unit and back up the current EQ state first.

---

## 8. Known limitations, discrepancies, and open questions

1. **Not Bluetooth.** No BT Classic/BLE, no pairing, no BT name. Any Bluetooth workflow is inapplicable. [Official TINY page](https://www.fiio.com/tiny), [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)
2. **No iOS configuration.** The FIIO Control app control path for TINY is Android-only; iPhone can use saved PEQ but cannot configure it. [Official FAQ #2](https://www.fiio.com/newsinfo/1097134.html), [Official FAQ #7](https://www.fiio.com/newsinfo/1097140.html)
3. **Web app requires Chromium/WebHID.** Safari/Firefox cannot control it; the official desktop path is browser-based, not a native Mac app. [caniuse](https://caniuse.com/webhid), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js)
4. **Web-vs-Android feature gap for TINY A.** The official current web bundle does not expose UAC switching for TINY A. The bundle has generic mic/LED components, but this research did not visually verify whether TINY A reaches them; FiiO's docs assign inline-control and RGB-off to the Android app. FiiO's product page claims the web can change UAC version, but the official implementation gates UAC to other models. Android app is the documented official way to switch UAC. A custom WebHID controller was later verified to switch UAC on firmware 1.3.0. [Official FAQ #6](https://www.fiio.com/newsinfo/1097138.html), [Official TINY page](https://www.fiio.com/tiny), [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [live validation](../live-validation.md)
5. **No macOS capture input observed.** On this unit macOS listed only output; the OSS reports a capture interface on its unit. Possible firmware/revision/inline-control-state difference. [Local system_profiler](<../../research-artifacts/sp_audio.json>), [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)
6. **iOS/macOS inline microphone calls:** FiiO explicitly says Apple devices do not support in-line mic calling. [Official FAQ #11](https://www.fiio.com/newsinfo/1097145.html)
7. **Windows driver + 4-pole inline headset:** may produce no sound; disable inline control via the Android app or uninstall the FiiO driver. [Official FAQ #8](https://www.fiio.com/newsinfo/1097141.html)
8. **DSD/exclusive mode:** DSD needs exclusive USB access; DoP ≤ DSD128, Native ≤ DSD256; exclusive-mode volume may be unavailable; Huawei exclusive playback may fail. [Official FAQ #10](https://www.fiio.com/newsinfo/1097144.html), [Official FAQ #14](https://www.fiio.com/newsinfo/1097151.html), [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
9. **EQ lowers volume** by design (automatic internal gain reduction). [Official FAQ #9](https://www.fiio.com/newsinfo/1097142.html)
10. **TINY B 4.4 mm is internally unbalanced**; TINY B cannot charge while listening. [Official TINY page](https://www.fiio.com/tiny), [Official comparison image](https://nwzimg.wezhan.net/contents/sitefiles3600/18000638/images/11640512.png)
11. **TINY A charging:** max 20 V/2 A per guide; charging current may deviate due to phone charging protocol. [Official TINY A quick start](https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf)
12. **Product-page copy-paste errors:** dual ES9068AS and 8 GB/TF-card claims are duplicated from MAGE/MELODY and should not be trusted for TINY. [Official TINY page](https://www.fiio.com/tiny), [MAGE](https://www.fiio.com/MAGE), [MELODY](https://www.fiio.com/melody)
13. **Firmware availability caveat:** web changelog shows TINY firmware was temporarily delisted in Aug 2025; the current bundle still lists TINY A/B and the official forum has current V1.3.0, but this research could not verify the live web updater (encrypted API). [Web app CHANGELOG](https://fiiocontrol.fiio.com/static/js/CHANGELOG-O5ouNiqt.js), [Official firmware thread](https://forum.fiio.com/note/showNoteContent.do?id=202603101718502593162)
14. **Q range discrepancy:** web UI default 0.25–8 vs OSS hardware-tested 0.1–10. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS](https://github.com/uvish/snowsky-peq-loader)
15. **Save-slot numbering is firmware-dependent:** official web app/fiiopeq use 160–162 for USER1–3, and save with `0xA0` was verified on 1.3.0; older OSS firmware 1.00 used flash slots 7/8/9. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md), [fiiopeq](https://github.com/uvish/snowsky-peq-loader)
16. **Non-unique serial:** `000000000000` on the test unit. Don't key device state on the serial. [Local ioreg](<../../research-artifacts/ioreg_iousb_full.txt>)
17. **UAC switching re-enumerates the device:** GET and SET work on firmware `1.3.0`. UAC 1.0 appears as PID `0x0146`, UAC 2.0 as PID `0x0147`, and HID control remained available in both modes on the reference unit. Audio interrupts and the app disconnects during the switch. Other firmware versions remain untested. [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [live validation](../live-validation.md)
18. **DAC filter / LED / inline control writes not verified on the test unit.** Treat as experimental until tested. [Local probe](<../../research-artifacts/hid_readonly_queries.txt>), [Third-party OSS](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)
19. **Preset names are writable through `0x30`:** the payload is the preset ID plus up to eight ASCII word characters as UTF-8 bytes. A live `TEST_123` write read back exactly and survived a replug without a `0x19` save. Legacy names can contain invalid UTF-8 bytes, so display decoding should remain tolerant. [live validation](../live-validation.md)
20. **Save timing and reload:** the short save ACK arrived after `0.048 s`, and no unsolicited report appeared within 25 seconds. Exact flash commit time is not observable without removing power. Applied RAM edits survived user and factory switches and `0x1B`; a physical replug was required to reload the saved preset. [live validation](../live-validation.md)

---

## 9. Reference hardware verification log (2026-12-27)

**Environment:** macOS 27.2.1 (build 26B131), arm64. A `SNOWSKY TINY A` was attached and was the system's default output device. **Only read-only HID queries were sent; no EQ, volume, UAC, LED, mic, or firmware settings were changed.**

| Check | Result | Artifact |
|---|---|---|
| USB enumeration | VID 0x2972, PID 0x0147, bcdDevice 0x0130, manufacturer FIIO, product `SNOWSKY TINY A`, serial `000000000000`; interfaces 0 HID, 1 Audio Control, 2 Audio Streaming OUT | [ioreg_iousb_full.txt](<../../research-artifacts/ioreg_iousb_full.txt>) |
| Audio enumeration | CoreAudio output `SNOWSKY TINY A`, manufacturer FIIO, 2ch, 48 kHz, default output; no input channels | [sp_audio.json](<../../research-artifacts/sp_audio.json>) |
| HID enumeration | `hidutil`: VID 0x2972, PID 0x147, usage page 12, usage 1, transport USB; hidapi: interface 0, usage page 12, usage 1, release 304 | [hid_readonly_queries.txt](<../../research-artifacts/hid_readonly_queries.txt>) |
| HID report descriptor | 3 report IDs: 3 (consumer), 0x4B, 0x07; max IN/OUT 64 bytes | [ioreg_iousb_full.txt](<../../research-artifacts/ioreg_iousb_full.txt>) |
| Read-only HID probe | Open VID 0x2972/PID 0x0147 succeeded; report ID 7 frames sent; see results below | [hid_readonly_queries.txt](<../../research-artifacts/hid_readonly_queries.txt>) |

### Read-only HID probe results (report ID 7)

| Query | Command | Reply payload | Interpretation |
|---|---|---|---|
| Firmware version | `0x0B` | `01 03 00` | Likely V1.3.0 (dot-decimal); matches official latest TINY A V1.3.0 |
| PEQ band count | `0x18` | `0A` | 10 bands |
| Active preset | `0x16` | `0A` | **Does not map cleanly to documented preset values (0–6, 160–162, 240); interpretation open.** |
| Global gain | `0x17` | `00 00` | 0.0 dB |
| Volume | `0x02` | `3C` | 60 |
| Volume balance | `0x07` | `00 00` | Center |
| UAC version | `0x20` | `01` | UAC 2.0 |
| In-line mic switch | `0x12` | `01` | On |
| LED light | `0x06` | `01` | On |
| PEQ band 0 | `0x15`, index 0 | `00 00 14 00 B6 00 4B 00` | Index 0, gain +2.0 dB, frequency 182 Hz, Q 0.75, filter type 0 (PEAK). **Device was not flat.** |

Notes:

- `VOL_MAX` (`0x01`), `FILTER_MODE` (`0x04`), and `PEQ_SWITCH` (`0x1A`) returned short notifications/ACKs rather than data in this simple probe; this is consistent with write-only/notification behavior but was not conclusive because notifications are asynchronous. [Third-party OSS PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md)
- The probe script and raw hex are in [hid_readonly_queries.txt](<../../research-artifacts/hid_readonly_queries.txt>). The Python hidapi and RapidOCR dependencies were installed only into the ignored `research-artifacts/pylibs` directory, not system-wide.

---

## 10. Sources, access notes, and artifacts

### Primary official sources

| Source | URL |
|---|---|
| FiiO TINY product page (official; covers TINY A/B) | <https://www.fiio.com/tiny> |
| FiiO TINY parameters page | <https://www.fiio.com/tiny_parameters> |
| FiiO TINY FAQ index | <https://www.fiio.com/TINY_faq> |
| TINY A quick-start guide (image PDF) | <https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-A.pdf> |
| TINY B quick-start guide (image PDF) | <https://fiio-instruction.fiio.net/%E5%BF%AB%E9%80%9F%E5%85%A5%E9%97%A8/2025/Tiny-B.pdf> |
| TINY A/B comparison image | <https://nwzimg.wezhan.net/contents/sitefiles3600/18000638/images/11640512.png> |
| TINY A English guide image (web app's guide link) | <http://fiio-bluetooth.fiio.net/TINY/tiny_a_guide_en.png> |
| FAQ #1: quick start guide & driver download | <https://www.fiio.com/newsinfo/1097133.html> |
| FAQ #2: How to use FiiO Control on TINY A/B | <https://www.fiio.com/newsinfo/1097134.html> |
| FAQ #3: connect to smartphone | <https://www.fiio.com/newsinfo/1097135.html> |
| FAQ #4: use with a computer (Windows/macOS) | <https://www.fiio.com/newsinfo/1097136.html> |
| FAQ #5: in-line control and recording | <https://www.fiio.com/newsinfo/1097137.html> |
| FAQ #6: PS5 and UAC1.0 | <https://www.fiio.com/newsinfo/1097138.html> |
| FAQ #7: customize PEQ | <https://www.fiio.com/newsinfo/1097140.html> |
| FAQ #8: computer troubleshooting | <https://www.fiio.com/newsinfo/1097141.html> |
| FAQ #9: volume lower after EQ | <https://www.fiio.com/newsinfo/1097142.html> |
| FAQ #10: DSD playback | <https://www.fiio.com/newsinfo/1097144.html> |
| FAQ #11: in-line microphone calls | <https://www.fiio.com/newsinfo/1097145.html> |
| FAQ #12: volume adjustment | <https://www.fiio.com/newsinfo/1097147.html> |
| FAQ #13: TINY A/B comparisons | <https://www.fiio.com/newsinfo/1097150.html> |
| FAQ #14: Huawei exclusive mode | <https://www.fiio.com/newsinfo/1097151.html> |
| TINY firmware thread (V1.3.0 / V1.4.0) | <https://forum.fiio.com/note/showNoteContent.do?id=202603101718502593162> |
| TINY A V1.3.0 firmware zip | <https://fiio-firmware.fiio.net/TinyAB/TINY%20A%20V1.3.0.zip> |
| TINY B V1.4.0 firmware zip | <https://fiio-firmware.fiio.net/TinyAB/TINY%20B%20V1.4.0.zip> |
| FiiO firmware download center | <https://forum.fiio.com/firmwareDown.do> |
| FiiO Control app download/changelog thread | <https://forum.fiio.com/note/showNoteContent.do?id=202105071628040377809&tid=17> |
| FiiO Control web app | <https://fiiocontrol.fiio.com/> |
| FiiO Control web app current JS bundle (v4.5.5, 2026-12-17) | <https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js> |
| FiiO Control web app changelog chunk | <https://fiiocontrol.fiio.com/static/js/CHANGELOG-O5ouNiqt.js> |
| FiiO PEQ settings instructions PDF (generic; older) | <https://fiio-file.fiio.net/70%E4%B8%8A%E4%BC%A0%E7%9A%84%E6%96%87%E4%BB%B6/PEQ%20Settings%20Instructions%20for%20FiiO%20Portable%20DAC%26AMP.pdf> |
| MAGE page (copy-paste comparison) | <https://www.fiio.com/MAGE> |
| MELODY page (copy-paste comparison) | <https://www.fiio.com/melody> |

### Web platform / browser support

- [MDN WebHID API](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API): limited availability, experimental, not Baseline.
- [Can I Use: WebHID](https://caniuse.com/webhid): Chrome/Edge/Opera supported; Firefox/Safari/iOS Safari not supported (data fetched 2026-12-27).

### Third-party open-source sources

- [w0palphotos/snowsky-tiny-a-oss](https://github.com/w0palphotos/snowsky-tiny-a-oss): Linux, MIT; [PROTOCOL.md](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/PROTOCOL.md), [README](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/README.md), [spec](https://github.com/w0palphotos/snowsky-tiny-a-oss/blob/main/docs/specs/snowsky-tiny-a.md).
- [uvish/snowsky-peq-loader](https://github.com/uvish/snowsky-peq-loader): macOS-focused `fiiopeq` CLI, MIT; supports TINY A/B.
- [ethanbarclay/fiioctl](https://github.com/ethanbarclay/fiioctl): cross-platform generic FiiO HID CLI/TUI, MIT.
- [adithyasource/fiiocontrol-oss](https://github.com/adithyasource/fiiocontrol-oss): reverse-engineered FiiO Control web drivers, Unlicense (JA11/BTR17 currently).
- [cscs54cs/devicePEQ](https://github.com/cscs54cs/devicePEQ): browser-oriented device control project, 0BSD; protocol source cited by `fiiopeq`.

### Access failures and caveats encountered

- **General web search was unavailable during this research pass.** DuckDuckGo HTML search was blocked and Bing results were unusable. Findings rely on direct HTTP fetches of official sites and public repositories. GitHub's repository search API worked; repository READMEs and raw files were fetched directly.
- **`snowsky.com` is not the official SnowSky site** as of 2026-12-27: it serves a parked/for-sale page with an `assets.abovedomains.com` script. `snowsky.cn`/`snowsky.com.cn` timed out; `snowsky.fiio.com` did not resolve; `www.fiio.com/tinya` and `/snowsky` returned 404. The official product page is <https://www.fiio.com/tiny>. [Saved snowsky_home.html](<../../research-artifacts/snowsky_home.html>)
- **FiiO firmware API** (`/ucenter-api/get-latest-firmware`, `/get-firmware-list`) returned HTTP 500 `SecurityException` “参数【cipherSign】解析异常” without the app's encrypted signature; live web firmware availability for TINY A was therefore not verified. [Saved probe output](<../../research-artifacts/webapp/firmware_api_probe.txt>)
- **TINY quick-start PDFs are image-only**; text was extracted with OCR (RapidOCR). OCR misread FiiO domains as “fio.com”/“fiocontrol.fio.com”; the real domain is `fiiocontrol.fiio.com`, confirmed by the live bundle. OCR text is saved at [manuals/Tiny-A-quick-start.txt](<../../research-artifacts/manuals/Tiny-A-quick-start.txt>) (empty; use OCR outputs [ocr-quickstart.txt](<../../research-artifacts/manuals/ocr-quickstart.txt>) and [tiny_a_guide_en_ocr.txt](<../../research-artifacts/guides/tiny_a_guide_en_ocr.txt>)).
- **TINY A V1.3.0 firmware zip download timed out** at ~39 MB of 130,753,088 bytes; contents/instructions were not inspected. The official thread was used for version/changelog.
- **FiiO PEQ instructions PDF** is generic and older; it does not list TINY A/B and should not be read as excluding them (the current web bundle and TINY-specific docs include TINY A/B). [PDF](https://fiio-file.fiio.net/70%E4%B8%8A%E4%BC%A0%E7%9A%84%E6%96%87%E4%BB%B6/PEQ%20Settings%20Instructions%20for%20FiiO%20Portable%20DAC%26AMP.pdf)
- **No browser session was opened** to click through the official web app. Official web support is established from the product page/quick start and the current official bundle; runtime UI behavior was not visually exercised. [Official web bundle](https://fiiocontrol.fiio.com/static/js/index-HneT3M3m.js), [Official TINY page](https://www.fiio.com/tiny)

### Saved artifacts (under `research-artifacts/`)

- [webapp/index.js](<../../research-artifacts/webapp/index.js>): official FiiO Control web bundle, v4.5.5; SHA-256 `0c72eaeedbdaf13996626d3ce8b37e507509b2a8c3cdf1331e8ab6640c209de4`.
- [webapp/tinya_bundle_excerpts.md](<../../research-artifacts/webapp/tinya_bundle_excerpts.md>): verbatim TINY-relevant code excerpts.
- [webapp/chunks/CHANGELOG.txt](<../../research-artifacts/webapp/chunks/CHANGELOG.txt>): web app changelog.
- [manuals/Tiny-A-quick-start.pdf](<../../research-artifacts/manuals/Tiny-A-quick-start.pdf>), [Tiny-B-quick-start.pdf](<../../research-artifacts/manuals/Tiny-B-quick-start.pdf>), [Tiny-A-vs-B-differences.png](<../../research-artifacts/manuals/Tiny-A-vs-B-differences.png>), [ocr-quickstart.txt](<../../research-artifacts/manuals/ocr-quickstart.txt>).
- [guides/tiny_a_guide_en.png](<../../research-artifacts/guides/tiny_a_guide_en.png>), [tiny_a_guide_en_ocr.txt](<../../research-artifacts/guides/tiny_a_guide_en_ocr.txt>).
- [faq/](<../../research-artifacts/faq/>): downloaded FAQ article HTML/text for all 14 TINY FAQ entries.
- [forum_tiny_firmware.html](<../../research-artifacts/forum_tiny_firmware.html>), [firmware_page_1.json](<../../research-artifacts/firmware_page_1.json>) … page 5: official firmware listing/thread.
- [forum_fiiocontrol_note.html](<../../research-artifacts/forum_fiiocontrol_note.html>), [forum_fiiocontrol_note.txt](<../../research-artifacts/forum_fiiocontrol_note.txt>): FiiO Control app changelog.
- [ioreg_iousb_full.txt](<../../research-artifacts/ioreg_iousb_full.txt>), [sp_audio.json](<../../research-artifacts/sp_audio.json>), [hid_readonly_queries.txt](<../../research-artifacts/hid_readonly_queries.txt>): reference device evidence.
- [oss/](<../../research-artifacts/oss/>): READMEs, protocol notes, and registry files from the third-party projects.

---

*End of report.*
