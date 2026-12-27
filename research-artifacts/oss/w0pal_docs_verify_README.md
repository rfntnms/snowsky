# Verification index

Per-feature proof documents. Each records the protocol facts behind the
feature, the exact commands, and the observed result from live sessions on
hardware `2972:0147` (SNOWSKY TINY A, bcdDevice 1.00, Fedora 44, hidraw).

| Document | Feature | Result |
|---|---|---|
| [hid-topology.md](hid-topology.md) | HID descriptor / report IDs | ✅ |
| [peq-bands.md](peq-bands.md) | 10-band PEQ read/write | ✅ via web JS + live hidraw |
| [global-gain.md](global-gain.md) | Global preamp gain | ✅ |
| [eq-switch.md](eq-switch.md) | EQ on/off switch | ✅ |
| [save-flash.md](save-flash.md) | Save to flash / persistence | ✅ |
| [uac-led-mic.md](uac-led-mic.md) | mic flag, vol 60A/120B, balance [R,L] ✅ · LED ❌ not working on TINY A |
| [mic-capture-interface.md](mic-capture-interface.md) | mic flag vs USB capture iface; UAC = Android-app-only | ⚠️ |
| [preset.md](preset.md) | Preset slot select | ✅ |
| [firmware-version.md](firmware-version.md) | Firmware version read | ✅ |
| [connect-error.md](connect-error.md) | Browser `connect error` root cause | ✅ reproduced + fixed |
| [close-eq-to-hip-hop.md](close-eq-to-hip-hop.md) | Preset EQ close → hip-hop (USBPcap) | ✅ 24 HID frames, 10 bands decoded |
| [jazz-to-close-eq.md](jazz-to-close-eq.md) | Preset jazz → close (USBPcap, preset 0xF0) | ✅ 24 HID frames, close = all 0Hz |

Shared transport facts used everywhere (details in
[PROTOCOL.md](../../PROTOCOL.md)):

* Config channel = interface 0 → `/dev/hidraw1`; writes go out as
  `[07] AA 0A 00 00 <cmd> <len> … 00 EE`, replies arrive as `[07] BB 0B …`.
* Frame builder `ut`, helpers `Ote`/`Mte`/`kte`/`Nte`/`zte`/`sk`/`lk`/`ok`/`BR`.
* Device is Full-Speed `2972:0147`, 63-byte vendor reports on IDs 7 and 75;
  vendor pages `FF01` only — no feature-report path needed.
