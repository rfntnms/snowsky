# SNOWSKY TINY A/B (2972:0147 / 2972:0148) protocol notes

Working notes for reverse engineering the FiiO SNOWSKY TINY config channel
on Linux. Borrowed from the WebHID bundle `index-Cv2NOJmJ.js` and verified
against live `2972:0147` hardware, two OTA images and Windows VM USBPcap.

## Device topology

```
Bus 001 Device 029: ID 2972:0147 FiiO SNOWSKY TINY A  bcdDevice 1.00  Full-Speed (12 Mb/s)

Device Descriptor:  bDeviceClass 239 (Misc), bcdUSB 2.00
Configuration 1:
  bNumInterfaces 4, MaxPower 100 mA, Bus-Powered

  Interface 0  HID  bInterfaceClass 3  EP6 IN  0x86 intr 64B  ──┐
                                         EP5 OUT 0x05 intr 64B  ├─ /dev/hidraw1
               HID Report Descriptor: 74 bytes
                 05 0c 09 01 a1 01 85 03 15 00 25 03 75 01 95 02 09 e9 09 ea 81 02
                 95 04 09 cd 09 cf 09 b5 09 b6 81 02 95 02 81 01
                 06 01 ff 85 4b 75 08 95 3f 09 01 81 03 95 3f 09 02 91 02
                         ^ reportId 75 (0x4B), 63 × 8-bit vendor IN/OUT
                 85 07 75 08 95 3f 09 03 81 03 95 3f 09 04 91 02 c0
                    ^ reportId 7, 63 × 8-bit vendor IN/OUT   <- TINY A/B active

  IAD  bFirstInterface 1, bFunctionClass 1 (Audio), bFunctionProtocol 32 (UAC2)
  Interface 1  Audio Control, no EPs, bcdADC 2.00, 2× CLOCK_SOURCE (48 k SOF)
  Interface 2  Audio Streaming OUT  (Playback, Speaker)
               alt 1: 2 ch PCM 16-bit, EP 7 OUT iso adapt 776 B
               alt 2: 2 ch PCM 24-bit, EP 7 OUT iso adapt 776 B
  Interface 3  Audio Streaming IN   (Capture, Microphone)
               alt 1: 1 ch PCM 16-bit, EP 1 IN  iso async  96 B
               alt 2: 2 ch PCM 24-bit, EP 1 IN  iso async 144 B
```

`xp(productName)` mapping from the web bundle:

```js
Z  = {FIIO_KA17:"FIIO KA17", JADEAUDIO_JA11:"JadeAudio JA11", USB20:"USB20",
      SNOWSKY_TINY_A:"SNOWSKY TINY A", SNOWSKY_TINY_B:"SNOWSKY TINY B", …}
BNe= {[Z.FIIO_KA17]:1, [Z.JADEAUDIO_JA11]:2, [Z.USB20]:0}
xp = e => BNe[Zx(e)] ?? 7   // TINY A/B fall through to 7
```

So the browser's `device.sendReport(7, frame)` is the real channel. Report 75
is enumerated but not used by the current web build (it appears to be the
legacy FF01 channel from the Walkplay reference).

## Transport

* **HID reports, not control transfers.** The web path calls
  `navigator.hid.requestDevice` → `device.open()` → `device.sendReport(7, buf)`
  and listens for `inputreport`. The Android native path also uses `UsbDeviceConnection`
  with `controlTransfer` for version strings but uses the same `AA/BB` framing for
  PEQ — the wire is HID.
* **Payload envelope: 64-byte interrupt reports on interface 0.** On Linux the
  same bytes are written with `os.write(hidraw_fd, bytes([7]) + frame)`.
  Replies arrive as `inputreport` with the same report ID prefix. The actual
  frame is shorter than 63 bytes; the HID report is zero-padded by the stack.
* **Framing borrowed from JA11/KT02H20 but with different constants.**
  JA11 uses report 2 and `AA 0A / BB 0B`. TINY uses report 7 and the web bundle's
  `ut` helper uses `0xAA/0xBB` as well but wraps a different command set.
* **Host `tcpdump` has no `usbmon` on this Fedora** (`tcpdump -D` lists only `any/lo`/`wlp1s0`, no `usbmon1`, `tshark` needs `wireshark` + `USBPcap` on Windows). All captures below are **Windows VM + USBPcap** on `\\.\USBPcap1` Port 19 (`SNOWSKY TINY A` + Speakers + Microphone).

## Frame grammar (HID report 7)

All frames are built by `ut(e,t,r,n)` in the bundle:

```js
ut = (e,t,r,n=[]) => {
  const a = n.length
  const i = [e,t,0,0,r,a, ...n, 0, 238]   // 238 = 0xEE
  return new Uint8Array(i)
}
// e = 170 (0xAA) write, 187 (0xBB) read
// t = 10 (0x0A) write, 11 (0x0B) read
// r = command, a = payload length, n = payload, tail = 00 EE
```

On the wire the first HID byte is the **report ID 7** (not part of `ut`);
the `ut` buffer is the HID report payload. So the kernel sees:

```
[07] AA 0A 00 00 <cmd> <len> <payload...> 00 EE   // write request (seq 00)
[07] BB 0B 00 00 <cmd> <len> <payload...> 00 EE   // read request (seq 00)
reply: [07] AA 0A 00 <seq> <cmd> <len> <resp...> <chk> EE  // write ACK, seq AC..B6
reply: [07] BB 0B 00 <seq> <cmd> <len> <resp...> <chk> EE  // read response, seq AC..B6
```

`read` and `write` share the same `cmd` number; direction is `AA` vs `BB`.
The reply echoes the `cmd` with `BB/AA` and adds a **1-byte seq** (`00` for host request, `AC`→`B6` for device replies, increments per transaction) and **1-byte checksum** (`chk`) before `EE`. Verified in `captures/close-eq-to-hip-hop.pcap:819` `07 AA 0A 00 00 16 01 06 00 EE` → `07 AA 0A 00 AB 16 01 06 83 EE` (seq `AB`, chk `83`). Band 0: `07 BB 0B 00 AC 15 08 00 00 1E 00 20 00 47 00 5C EE` (seq `AC`, chk `5C`). Validation in the bundle: `zo(reply, n)` checks `reply[0]==0xBB && reply[1]==0x0B && reply[5]==len` (ignores seq/chk) and overall length `n`.

Timeouts are 2–3 s per request, 20 s for `getEqBands` (fan-out over 10 bands). `snowsky_tiny_a/protocol.py:40` `parse_get_band_reply` tolerates `seq` at `data[3]`.

## Command table

| Dir | Cmd (dec) | Hex | Helper | Payload (`len`) | Meaning |
|-----|-----------|-----|--------|-----------------|---------|
| W | 21 | 0x15 | `Ote(idx,freq,gain,q,type)` | 8: `[idx, g1,g2, f1,f2, q1,q2, type]` | **Set one PEQ band** (RAM) |
| R | 21 | 0x15 | `Mte(idx)` | 1: `[idx]` | **Get one PEQ band** |
| R/W | 24 | 0x18 | `$te` / apply | R:0, W:`[1]` | **Get band count** (reply[6]=10) / write = "Apply to RAM" (ja11-config naming; harmless on TINY) |
| W | 22 | 0x16 | `ik(preset)` | var: `oc(preset)` | **Set EQ preset slot** (`F0`=Close, `06`=Hip-Hop) |
| R | 22 | 0x16 | `ok()` | 0 | **Get EQ preset slot** (reply `BB 0B … 16 len payload`) |
| W | 23 | 0x17 | `kte(gain)` | 2: `Rte(gain)` | **Set global gain** |
| R | 23 | 0x17 | `Nte()` | 0 | **Get global gain** |
| W | 25 | 0x19 | `zte(preset)` | 1: `[slot]` | **Save to flash** — only USER slots 7/8/9 commit; factory slots ACK'd but discarded |
| W | 26 | 0x1A | `sk(val)` | 1: `[0/1]` | **Set EQ switch** (0 off, 1 on, write-only `00EE` on TINY) |
| R | 26 | 0x1A | `lk()` | 0 | **Get EQ switch** (reply[6] = 0/1) |
| R | 11 | 0x0B | `BR()` | 0 | **Get firmware version** (reply[5]=len, bytes 6.. ) |
| W | 27 | 0x1B | `Gte()` | 0 | **Reset PEQ to flat** |
| W | 48 | 0x30 | `Bte(idx,name)` | var | Preset name write (web preset DB) |
| R | 48 | 0x30 | `Fte(idx)` | var | Preset name read |
| W | 1 | 0x01 | `qte(val)` | 1 | Volume max mode `60=60A / 120=120B` — **write-only** on TINY |
| R/W | 2 | 0x02 | `Kte/Wte` | 1 | Volume level `0..60` (`R` reply verified: `02 01 3C` = 60/60) |
| R | 4 | 0x04 | `Zte/Xte` | 1 | DAC filter — read ACKs w/o data on TINY |
| R/W | 7 | 0x07 | `jte/Yte` | 2 | Channel balance — **wire layout `[RIGHT, LEFT]`** (user-verified: `[0,12]` = LEFT-dominant); center `00 00` |
| W | 16 | 0x10 | `Vte/Ute` | 1 | **Screen orientation** (`getScreenOrientation` in web bundle) — NOT UAC version; no-op on screenless TINY |
| W/R | 18 | 0x12 | `tre/ere` | 1 | **In-line mic switch** `1`=on `0`=off (read verified). **DSP-mute only** — proven NOT to gate the USB capture interface (flag on/off + real re-enum keeps `bNumInterfaces` unchanged) |
| W | 51 | 0x33 | `ure`/`cre` | 6: `[idx bright(0-100) R G B mode]` | **LED** — modes `0=OFF 1=STATIC 2=BREATHING 3=FLASHING 4=SPECTRUM 5=RAINBOW 6=CHASE 7=MUSIC 255=EXT`. ⚠️ **NOT WORKING on TINY A**: frames accepted, read ACKs w/o data, but no visible LED change — the TINY's LED opcode likely differs from the web bundle's `ure` (which targets screened FiiO devices). Needs Android-app capture |

### Notification frame `00 EE <ctr> <seq>` (write-only commands)

Commands without a data payload reply (UAC, vol-max, LED, filter, mic-monitor/mic-vol reads, and the flash-save ACK) answer with a 4-byte **notification**: `00 EE <counter> <seq>` where `<counter>` is a device-wide running transaction id (observed `09,0A,…` incrementing across different commands, followed seamlessly by the next `BB` reply's seq). Treat any report starting `00 EE` as an ACK, not data.

Captured preset indices: `close-eq-to-hip-hop.pcap:819` `16 01 06` (Hip-Hop) and `jazz-to-close-eq.pcap:2593` `16 01 F0` (Close, `240`).

### Preset slots & flash-save semantics (verified live 2026-08-28)

`tools/dump_all_presets.py` dumps every slot; FiiO's FAQ (`fiio.com/newsinfo/1097140.html`) confirms 7 factory presets + **3 user-custom PEQ slots**:

| Slots | Kind | Band writes (0x15 W) | Save (0x19) | Content |
|-------|------|----------------------|-------------|---------|
| 0–6, `F0` | **Factory ROM** | silently **discarded** (readback unchanged) | ACK'd but **discarded** | 0=Home flat-low/boost-high, 1=Jazz, 2=Pop, 3=Rock, 4=Dance, 5=R&B, 6=Hip-Hop, F0=Close (all 0 Hz) |
| 7/8/9 | **User flash** | take effect | **commit** | factory = 31/62/…/16000 Hz flat Q1.0 |

Boot behaviour: once any user slot has been saved, boot restores RAM from it (reported active preset `9`, but bands = last saved user data). Save frame `07 AA 0A 00 00 19 01 07 00 EE`; ACK is a **nonstandard short frame** `00 EE 01 <seq>` (not the usual `AA` frame), then ~8.6 s later the device **pushes an unsolicited 10-band broadcast** (`BB 0B <seq> 15 08 …`) of the just-committed flash state. The earlier belief that `save` must target `0,1,6,F0` was wrong — those writes were silently dropped, which is exactly why settings appeared to "revert" to the `250 +3.0 / 500 +2.4 / 16000 +4.0` factory profile on replug.

Plus system commands used by the heartbeat port `gBe` (CDC serial, not HID):

```
DEVICE_STATE (48):  connectCmd  Ks(WRITE, SYSTEM_INDEX, DEVICE_STATE, [17,0])
                    keepAlive   Ks(…, [102,0])
DEVICE_MODE_LOAD/DEVICE_UPLOAD/DOWNLOAD etc — K17/K19 only
```

## Payload codecs

```js
// byte helpers
oc = (value, bytes) => big-endian bytes of value (value>>>0)
Cn = (bytes, signed) => big-endian bytes → int, signed shifts trick
Ga = {PEQ_INDEX_BYTE:6, GAIN_BYTE_1:7, GAIN_BYTE_2:8,
      FREQ_BYTE_1:9, FREQ_BYTE_2:10, QVALUE_BYTE_1:11, QVALUE_BYTE_2:12,
      FILTER_TYPE_BYTE:13}

// gain: signed Q, ×10, 2 bytes
Rte = gain => oc(Math.round(gain*10), 2)          // e.g. +3.5 → [0x00,0x23]
Dw  = (b1,b2) => Cn([b1,b2], true) / 10

// freq: unsigned, ×1, 2 bytes
I6e = freq => oc(freq, 2)                         // 1000 → [0x03,0xE8]
Dte = (b1,b2) => Cn([b1,b2])

// q: unsigned Q×100, 2 bytes
L6e = q => oc(Math.round(q*100), 2)               // 0.70 → [0x00,0x46]
Pte = (b1,b2) => Cn([b1,b2]) / 100

// filterType: enum Ke  0=PEAK 1=LOW_SHELF 2=HIGH_SHELF 3=BAND_PASS
//                        4=LOW_PASS 5=HIGH_PASS 6=ALL_PASS
Ke  = {PEAK:0, LOW_SHELF:1, HIGH_SHELF:2, …}

// preset index: oc(preset) (variable length, usually 1 byte)
ik  = preset => ut(170,10,22,[...oc(preset)])
```

So `Ote(3, 2000, -2.5, 0.8, 0)` builds:
`AA 0A 00 00 15 08 03 FF E7 07 D0 00 50 00 00 EE`
where `FF E7` = −25/10, `07 D0` = 2000, `00 50`=80/100.

## Examples

**Get band 2:**
```
write: 07 BB 0B 00 00 15 01 02 00 EE
reply: 07 BB 0B 00 AC 15 08 02 00 1E 03 E8 00 46 00 5C EE
                         ^ idx  ^ gain  ^ freq ^ q  ^ type chk
```
Decoded: idx 2, gain +3.0 dB (0x001E=30), freq 1000 Hz (0x03E8), Q 0.70, PEAK, `chk 5C`.

**Set band 0 to low-shelf 80 Hz +4.0 dB Q 0.7, then save (user slot 7):**
```
07 AA 0A 00 00 16 01 07 00 EE                // switch to user slot 7 (REQUIRED for writes)
07 AA 0A 00 00 15 08 00 00 28 00 50 00 46 01 00 EE
07 AA 0A 00 00 19 01 07 00 EE                // save -> ACK `00 EE 01 <seq>`, commit ~8.6 s
```

**Get global gain:**
```
07 BB 0B 00 00 17 00 00 EE  ->  07 BB 0B 00 33 17 02 00 00 0C EE  // 0.0 dB
07 BB 0B 00 33 17 02 FF BA 0C EE  // -7.0 dB Hip-Hop
```

**Close preset (jazz-to-close-eq.pcap:2593):**
```
07 AA 0A 00 00 16 01 F0 00 EE → 07 AA 0A 00 28 16 01 F0 7B EE
07 BB 0B 00 29 15 08 00 00 00 00 00 00 00 5C EE  // band 0 all 0
```

## Hex map of firmware images (TINYA.bin / TINYB.bin)

Both OTA images are 126152 B, entropy ~6.7, header `6f 00 40 0a 53 50 56 40`
(`SPV@`) + SpaceTouch tags:

```
0x0000: 6f 00 40 0a 53 50 56 40 00 10 00 48 41 4d 41 4f   // o.@.SPV@...HAMAO
0x0010: 00 b0 00 00 b4 cd 00 48 c0 cd 00 48 04 00 00 00
0x0020: 43 50 55 00 00 00 00 48 c8 ec 01 00 ...        // CPU / MOD / PBK / EXT tags at 0x2000-step
0x1000: b7 52 00 20 03 a3 02 01 83 a3 42 01 ...        // RV32I image start (lui/addi)
```

Diff between A and B is 1 byte at 0x002C (`01 06 af` vs `4f 06 af`) and the
USB PID in the descriptor region around `0x1A00` (`12 01 00 02 …`). The
T-shaped board flag lives there, so cross-flashing preserves audio but breaks
charging / dual-output routing without repatching GPIO.

## Security notes

No auth or signing is enforced on the HID channel. Any process that can open
`/dev/hidraw1` (or any WebHID page the user grants) can reprogram the 10-band
PEQ. The path is the same one used by the official web app, so the threat
model is already "whoever can open HID can tune your dongle". The firmware
header is not encrypted; `hexdump -C TINYA.bin | head` is the raw DSP image.
See [REVERSING.md](REVERSING.md) for the full discussion.
