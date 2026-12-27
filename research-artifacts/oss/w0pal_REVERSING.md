# How this driver was reverse engineered

Nobody working on this project needs to read RISC-V assembly. The decoded
protocol lives in plain English in [PROTOCOL.md](PROTOCOL.md); this note only
records how those facts were obtained, so future work can redo or extend the
analysis without starting from zero.

## Source material

| File | Role |
|------|------|
| `fiio-control.apk` (152 MB, 2026-08-28) | Android driver package, Flutter + native `libapp.so`, contains `TinyActivity` |
| `https://fiiocontrol.fiio.com/welcome` (`/static/js/index-Cv2NOJmJ.js`, ~2.3 MB) | Chrome WebHID web driver, minified but fully recoverable |
| `https://fiio-bluetooth.fiio.net/TINY/TINYA.bin` (126152 B) / `TINYB.bin` (same size) | OTA firmware images for the SPV4040, header `6f 00 40 0a 53 50 56 40` (`SPV@`) |
| `docs/specs/spacetouch-spv4040.md` + SpaceTouch SPV4040 QFN40 reference | SoC pinout, clock (SOF-synced PLL), RISC-V D25F @ 120 MHz, 256 kB Flash |
| Live hardware `2972:0147` on Fedora 44, bus 001 | `lsusb -v` / hidraw / report descriptor ground truth |
| `captures/close-eq-to-hip-hop.pcap` (8.0M, 3911 pkts) + `captures/jazz-to-close-eq.pcap` (7.8M) | Windows VM USBPcap ground truth for preset `06` (Hip-Hop) and `F0` (Close) |

Vendor material is NOT committed (see `.gitignore`): the APK, its apktool
decomposition, OTA firmware bins and USB captures are all gitignored. Fetch them
yourself from the URLs above and `docs/CAPTURE-GUIDE.md` — everything in this
repo is original analysis, no vendor blobs.

## Regenerating the APK view

```sh
apktool d fiio-control.apk -o /tmp/fiio-control-apktool --force
ls /tmp/fiio-control-apktool/smali/com/fiio/controlmoduel/model/tiny/
cat /tmp/fiio-control-apktool/smali/com/fiio/controlmoduel/model/tiny/activity/TinyActivity.smali
strings fiio-control.apk | grep -i tiny
strings lib/arm64-v8a/libapp.so | grep -i "fiiocontrol\|peq\|hid"
```

`TinyActivity` extends `TinyOtaUpgradeActivity` → `BaseUsbControlActivity`.
It opens `UsbDeviceConnection` with `controlTransfer(0x40,0x06,…)` /
`0xC0/0x0C` for firmware version and CDC-ACM OTA. The PEQ path is delegated to
Flutter's `libapp.so` via `com.fiio.control/flutter_channel` — Java smali alone
does not contain the HID PEQ frames. The Flutter snapshot holds strings like
`package:flutter_module/fiio_v2/device_control/common/ctrl/universal_peq_common_ctrl.dart`
and `CONTROL_AE_AVAILABLE_MODES`, confirming the PEQ logic is Dart, not Java.

## Regenerating the web disassembly

```sh
curl -sL https://fiiocontrol.fiio.com/static/js/index-Cv2NOJmJ.js -o /tmp/web.js
grep -n "requestDevice\|sendReport\|xp\|BNe\|Mte\|Ote" /tmp/web.js
python3 -c "import re; data=open('/tmp/web.js').read();
 print(re.search(r'BNe=\{[^}]+\}', data).group(0))
 print(re.search(r'xp=e=>\{[^}]+\}', data).group(0))"
```

The `.js` is Vite/Rollup-bundled Vue. No source map is shipped. All PEQ
constants survive minification because they are enum values.

## Already-decoded landmarks in the web driver

| Symbol (minified) | What it is |
|---|---|
| `BNe` | ` {[Z.FIIO_KA17]:1,[Z.JADEAUDIO_JA11]:2,[Z.USB20]:0}` — reportId map, default `7` |
| `xp` | `e=> BNe[Zx(e)] ?? 7` — TINY A/B both fall through to **report 7** (75 is legacy FF01) |
| `Z` (enum) | product names: `SNOWSKY_TINY_A` (`0x0147`), `SNOWSKY_TINY_B` (`0x0148`), `FIIO_KA17`, `JadeAudio JA11`, … |
| `Zx` | `e=> kNe.find(n=> t===n \|\| t.includes(n))` — fuzzy product match |
| `Ga` | `PEQ_INDEX_BYTE=6 … FILTER_TYPE_BYTE=13` — 8-byte payload layout for `Ote` |
| `Rte` / `Dw` / `I6e` / `Pte` / `L6e` | fixed-point codecs: gain×10 / freq / q×100 (`-12..12`, `20..20000`, `0.1..10`, Q=0 → `inf`) |
| `ut` | ` (e,t,r,n)=> new Uint8Array([e,t,0,0,r,n.length,...n,0,238])` — HID frame builder, header `0xAA/0xBB` + seq `00` / `AC..` + chk |
| `Ote` | `ut(170,10,21,[idx, g1,g2, f1,f2, q1,q2, type])` — **write band RAM** (`0x15`) |
| `Mte` | `ut(187,11,21,[idx])` — **read band** |
| `kte` / `Nte` | `ut(170/187,10/11,23,[g1,g2])` — global gain write/read (`0x17`) |
| `zte` | `ut(170,10,25,[slot])` — **save to FLASH** (`0x19`); only user slots **7/8/9** commit, factory 0–6/F0 ACK'd but discarded (proved via `tools/dump_all_presets.py`) |
| `sk` / `lk` | `ut(170/187,10/11,26,[on])` — EQ switch (`0x1A`, write-only `00EE` on TINY) |
| `ok` / `ik` | `ut(187/11,22)` / `ut(170,10,22,[...oc(preset)])` — preset slot read/write (`0x16`, `F0` = Close) |
| `BR` | `ut(187,11,11)` firmware version |
| `bR` | HID transport class: `sendReport(reportId, Uint8Array)` → `navigator.hid` |
| `qte`/`Hte` (`0x01`), `Kte`/`Wte` (`0x02`), `jte`/`Yte` (`0x07`) | vol-max `60A/120B`, vol `0..60`, balance `L12..R12` |

Call sites: `getEqBandItem -> Mte`, `setEqBandItem -> Ote`, `getEqBands`
loops `0..N-1` with `Promise.all` + `clearReceivedCache(/^bb0b000015/)`,
`getEqPre -> ok (F0 close, 06 hip-hop)`, `setSaveEqToDevice -> zte(pre)`; save commits only for user slots 7/8/9 (ACK `00 EE 01 <seq>`, then ~8.6 s unsolicited 10-band broadcast). Filter types are `Ke`
(`PEAK=0 LOW_SHELF=1 HIGH_SHELF=2 …`).

Frame grammar + seq/chk: see PROTOCOL.md.

## Methodology that worked

1. **Live hardware first.** `lsusb -v -d 2972:0147` gives the USB topology
   (4 interfaces, HID on 0, UAC2 on 1–3). The report descriptor is authoritative:
   `05 0c 09 01 a1 01 85 03 … 06 01 ff 85 4b 75 08 95 3f … 85 07 …` → vendor
   pages FF01 with two 63-byte channels (IDs 75 and 7). Live TINY A enumerates
   `bcdDevice 1.00`, `iProduct SNOWSKY TINY A`. `0x0A53505640` header match across both OTA bins.
2. **Reuse public work first.** JA11 (`2972:0102`) uses the KT02H20 HID dialect
   (`0xAA 0x0A … 0xEE`, report 2) already documented in
   https://github.com/adithyasource/fiiocontrol-oss (`src/libs/devices/fiioJa11.js`)
   and https://github.com/Ircama/ja11-config (C + hidapi). The TINY dialect reuses
   the same `AA/BB` wrapper but changes report IDs, command IDs and adds `seq`/`chk` — diffing those two drivers isolates what is TINY-specific.
3. **Static over dynamic for the web driver, then VM USBPcap for ground truth.** The site served `index-Cv2NOJmJ.js`
   with no source map, but deduping the bundle via `grep -n requestDevice`
   already locates the HID layer. Once `ut` and `Ga` were identified, the entire
   PEQ surface was recoverable, but **host `tcpdump -D` has no `usbmon`** on this Fedora (`tshark` lists only `any/lo`), so **Windows VM + USBPcap** was required for `save`/`F0` (see `docs/CAPTURE-GUIDE.md`). `captures/jazz-to-close-eq.pcap:2593` `07 AA 0A 00 00 16 01 F0 00 EE` → `F0` close, `close-eq-to-hip-hop.pcap:819` `16 01 06` → hip-hop, with `seq AC..B5` + `chk` before `EE`.
4. **apktool + strings for the Android side.** `strings libapp.so` leaks
   `fiio-control.fiio.com`, `TINYA.bin`, `TINYB.bin`, `controlTransfer`,
   `bulkTransfer` and the OTA `versionA.txt`/`versionB.txt` URLs. This confirms
   the APK and web paths share the same command IDs. Phone capture via `usbmon` is impossible without root/MITM (`android.stackexchange.com/questions/221019`); use VM USBPcap or BeagleBone+GIMX.
5. **Firmware entropy as sanity check.** Both OTA bins are 126152 B, entropy
   ~6.71, header `SPV@` + `HAMAO`/`CPU`/`MOD`/`PBK`/`EXT` tags, then RV32 code at
   `0x1000` starting with `b7 52 00 20 …` (`lui t0,0x2000` style). The header
   indicates a SpaceTouch container, not a bare ELF — `riscv32-unknown-elf-objdump`
   will mis-decode offset 0; load base `0x00000000` per `docs/specs/spacetouch-spv4040.md`
   `0x0000_0000–0x0003_FFFF Flash`. Q=0 rejected (`q 0.1..10` `snowsky_tiny_a/protocol.py:62`) to avoid `inf`.
6. **Guides worth reading (mandatory for DAC reversing):**
   - https://santeri.pikarinen.com/pages/usb_hid_reverse_engineering/
   - https://holland.sh/post/crafting-drivers-libusb/
   - https://blog.lx862.com/blog/2024-05-13-reverse-engineering-a-mouse/
   - https://github.com/santeri3700/hyperx_pulsefire_dart_reverse_engineering
   - Device-PEQ aggregator: https://github.com/jeromeof/devicePEQ (`fiioUsbHidHandler.js`, `walkplayHidHandler.js`)
   - `wiki.wireshark.org/CaptureSetup/USB` + `docs.kernel.org/usb/usbmon.html`

## Decoding without the VM (what the site's `connect error` hides)

Once the HID report descriptor was dumped, the browser failure mode was
reproducible without Wireshark. The site's minified handler does:

```js
xp = e => BNe[Zx(e)] ?? 7
await navigator.hid.requestDevice({filters})
await device.open()
await device.sendReport(reportId, ut(...))
```

On Fedora, `hidraw` is `root:root 0600` by default. `requestDevice` returns
`NotAllowedError` which the glue maps to `en.error("connect error")` without
printing the HID error to `console`. Fixing host permissions (udev `TAG+="uaccess"`
`MODE="0666"` `udev/70-snowsky-tiny-a.rules:1`, no `plugdev` on Fedora) makes the same page succeed. Host `tcpdump` still has no `usbmon`, so VM USBPcap is required for `save`/`F0`.

If you ever need deeper static work, Ghidra (headless) gives function
boundaries that `strings` + `grep` lack; everything above was done with
`apktool` + `grep` + `strings` + `tshark -x` on `07…EE` (report 7).

For the hands-on USB capture workflow (VM setup, segment checklist, decode
loop), see [docs/CAPTURE-GUIDE.md](docs/CAPTURE-GUIDE.md).

## Round 2 (2026-08-29): flash semantics, LED, mic, balance — what cracked each

| Problem | Technique that solved it | Result |
|---|---|---|
| "EQ reverts on replug" | **State-space probing**: `tools/dump_all_presets.py` switched to every preset slot and dumped bands → slots 0–6/F0 held factory ROM content untouched despite our saves → `0x19` only commits for user slots **7/8/9** (matches FiiO FAQ "7 presets + 3 custom") | `save` = user slot 7; persistence proven via unbind/bind + physical replug |
| Reply desync after replug | Read the transport, not the protocol: `send_recv` read exactly one report and never validated → stale queued reports shifted every parse. Fixed with drain + cmd-echo validation | robust transport |
| Save "timed out" | **Raw listen** (os.read loop printing every report with timestamps): save ACKs with a nonstandard short frame `00 EE <ctr> <seq>`, then ~8.6 s later the device pushes an unsolicited 10-band broadcast of the committed state | write-ACK tolerance in `send_recv` |
| LED payload guess | Recovered minified builders by grepping the bundle for the cmd number (`grep -o` on `170,10,51` + context) → `ure`/`cre` pair + `Rw` mode enum (`0=OFF 1=STATIC …`); our first frame always sent `mode=0` (= OFF) | correct frame built — **but LED still does not visibly change on TINY A** (user-verified): the `0x33` opcode likely belongs to screened FiiO devices; TINY's real LED opcode needs the Android app |
| Balance inverted (`R12` went left) | Bundle `jte` sends `[0,e]` for positive — same bytes as ours — so the difference was **semantic**, not syntactic: wire layout is `[RIGHT, LEFT]`. Confirmed by user's ears + read-back parse | sign convention flipped, `[6]=R [7]=L` |
| `uac 1|2` writes were bogus | Grep the bundle for the command's *call site*, not just the builder: `Vte` (cmd `0x10`) is used by `getScreenOrientation`/`setScreenOrientation` — **not UAC**. Web bundle contains zero UAC strings | UAC toggle = Android-app-only; opcode unknown until APK/USBPcap |
| "mic off did nothing" | **Empirical layer separation**: toggled cmd-18 flag + forced real re-enum (`authorized 0→1`) → `bNumInterfaces` stayed 3 with flag on or off. The USB capture interface (iface 3) is missing entirely (4→3 since project start) — flag is a DSP mute of a nonexistent path | capture-interface gate lives in the Android-app-only UAC/descriptor state |

Meta-lessons: (1) minified builders are recoverable by grepping the bundle for
the command number, but **always check the call site** — a builder name can be
reused for a different feature on another device in the family; (2) when two
readings disagree, probe the device state space directly (slot dumps, re-enum
tests) instead of trusting either; (3) `00 EE <ctr> <seq>` is an ACK, never data;
(4) report-ID 7 framing is shared across the FiiO line, but per-device opcodes
must be verified on the device itself.
