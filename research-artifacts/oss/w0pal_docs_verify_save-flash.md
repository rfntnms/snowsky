# Verified: Save to flash (persistence across power cycle)

**Status:** ✅ FIXED & proven · **Date:** 2026-08-28 · **Tools:** `tools/dump_all_presets.py`, `tools/test_user_slot.py`

## Root cause of the "revert to Jazz/factory" bug

The dongle has **7 factory presets (ROM) + 3 user-custom flash slots** (FiiO FAQ `fiio.com/newsinfo/1097140.html`; matches our live dump):

* Slots **0–6 and 0xF0**: factory ROM. Band writes (`0x15` W) **and** saves (`0x19`) are **ACK'd but silently discarded** — readback proves writes never landed (`32Hz 5.5dB` marker stayed `0Hz 0.0dB` while on `F0`).
* Slots **7/8/9**: user flash. Writes take effect; save commits.
* Boot: restores RAM from the last **successfully saved user slot** (reported active preset `9`; bands = last saved data).

All earlier `save` attempts targeted `0,1,3,6,F0` → dropped → every replug reloaded the factory slot‑0 profile (`250 +3.0 / 500 +2.4 / 1000 +2.0 / 16000 +4.0`), which looked like a "revert to Jazz".

## Protocol facts

* Save: `07 AA 0A 00 00 19 01 07 00 EE` (slot 7)
* ACK is a **nonstandard short frame** `00 EE 01 <seq>` (not the usual `AA 0A … chk EE`) — strict matchers time out here
* ~8.6 s after save the device **pushes an unsolicited 10-band broadcast** `BB 0B <seq> 15 08 …` = the committed flash state
* Band writes are **only accepted while a user slot (7/8/9) is the active preset context** → always `set preset 7` before writing (tools do this)

## Test procedure & evidence

```sh
$ python3 tools/reset_gain_zero.py          # set_preset(7) → 10 flat bands → apply → save(7)
$ python3 -m snowsky_tiny_a peq set 1 --freq 100 --gain 7 --q 0.71
$ python3 -m snowsky_tiny_a save            # saved to flash (user slot 7 / 0x07)
$ run0 bash -c 'echo "1-1" > /sys/bus/usb/drivers/usb/unbind && sleep 3 && echo "1-1" > /sys/bus/usb/drivers/usb/bind'
$ python3 -m snowsky_tiny_a peq list
1:   100 Hz   +7.0 dB  Q 0.70  PEAK          # PERSISTED ✔
$ python3 -m snowsky_tiny_a peq set 3 --freq 250 --gain -4 --q 0.71 && python3 -m snowsky_tiny_a save
$ # unbind/bind again → 100 Hz +7.0 AND 250 Hz -4.0 both persist ✔
```

`tools/test_user_slot.py 7` automates write→save→replug→verify (`PERSISTED` / `REVERTED`).
Slot 8/9 remain factory-flat `Q1.0` defaults; slot 7 is the one the CLI uses.

## Failure modes seen on the way

* Saving to factory slots (0–6, F0): ACK ok, **no commit** — the original bug.
* Writing bands while a factory preset is active: silently ignored (looks like "EQ won't change").
* Saving while RAM is in a factory context (e.g. after `set preset 240`) writes **zeros** to slot 7 — always `set preset 7` first.

## Related code

`snowsky_tiny_a/cli.py::cmd_save` (apply + `build_save(7)`), `snowsky_tiny_a/protocol.py::build_save`, `snowsky_tiny_a/hidraw.py::send_recv` (drain + write-ACK tolerance), `tools/reset_gain_zero.py`, `tools/dump_all_presets.py`.
