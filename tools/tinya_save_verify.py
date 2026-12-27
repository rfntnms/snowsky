#!/usr/bin/env python3
"""Native HID backup / save-verification helper for SNOWSKY TINY A.

This script is intentionally narrow: it talks to the dongle with hidapi,
dumps the three user PEQ slots, and can perform the controlled save/replug
verification and restore. It does not touch UAC, LED, or other settings.

Install hidapi into research-artifacts/pylibs first (see CONTRIBUTING.md):

    python3 -m pip install --target research-artifacts/pylibs hidapi

    python3 tools/tinya_save_verify.py backup --out backups/tiny-a-presets.json
    python3 tools/tinya_save_verify.py prepare-test --preset 160 --band 0 --delta 0.1 --state-out backups/test-state.json
    python3 tools/tinya_save_verify.py verify-test --state backups/test-state.json
    python3 tools/tinya_save_verify.py restore --backup backups/tiny-a-presets.json --preset 160
    python3 tools/tinya_save_verify.py verify-restored --backup backups/tiny-a-presets.json
"""

from __future__ import annotations

import argparse
import copy
import json
import struct
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
PYLIB = ROOT / "research-artifacts" / "pylibs"
if str(PYLIB) not in sys.path:
    sys.path.insert(0, str(PYLIB))

import hid  # type: ignore  # noqa: E402

VENDOR_ID = 0x2972
PRODUCT_ID = 0x0147
REPORT_ID = 7
REPORT_LENGTH = 63

GET_HEAD, GET_START = 0xBB, 0x0B
SET_HEAD, SET_START = 0xAA, 0x0A
STOP_BYTE = 0xEE

CMD = {
    "VOLUME": 0x02,
    "FIRMWARE": 0x0B,
    "PEQ_PARAMS": 0x15,
    "PEQ_PRE": 0x16,
    "GLOBAL_GAIN": 0x17,
    "PEQ_COUNT": 0x18,
    "PEQ_SAVE": 0x19,
    "UAC_VERSION": 0x20,
    "PEQ_NAME": 0x30,
}

USER_PRESETS = (160, 161, 162)

_CRC_TABLE = [
    0, 94, 188, 226, 97, 63, 221, 131, 194, 156, 126, 32, 163, 253, 31, 65,
    157, 195, 33, 127, 252, 162, 64, 30, 95, 1, 227, 189, 62, 96, 130, 220,
    35, 125, 159, 193, 66, 28, 254, 160, 225, 191, 93, 3, 128, 222, 60, 98,
    190, 224, 2, 92, 223, 129, 99, 61, 124, 34, 192, 158, 29, 67, 161, 255,
    70, 24, 250, 164, 39, 121, 155, 197, 132, 218, 56, 102, 229, 187, 89, 7,
    219, 133, 103, 57, 186, 228, 6, 88, 25, 71, 165, 251, 120, 38, 196, 154,
    101, 59, 217, 135, 4, 90, 184, 230, 167, 249, 27, 69, 198, 152, 122, 36,
    248, 166, 68, 26, 153, 199, 37, 123, 58, 100, 134, 216, 91, 5, 231, 185,
    140, 210, 48, 110, 237, 179, 81, 15, 78, 16, 242, 172, 47, 113, 147, 205,
    17, 79, 173, 243, 112, 46, 204, 146, 211, 141, 111, 49, 178, 236, 14, 80,
    175, 241, 19, 77, 206, 144, 114, 44, 109, 51, 209, 143, 12, 82, 176, 238,
    50, 108, 142, 208, 83, 13, 239, 177, 240, 174, 76, 18, 145, 207, 45, 115,
    202, 148, 118, 40, 171, 245, 23, 73, 8, 86, 180, 234, 105, 55, 213, 139,
    87, 9, 235, 181, 54, 104, 138, 212, 149, 203, 41, 119, 244, 170, 72, 22,
    233, 183, 85, 11, 136, 214, 52, 106, 43, 117, 151, 201, 74, 20, 246, 168,
    116, 42, 200, 150, 21, 75, 169, 247, 182, 232, 10, 84, 215, 137, 107, 53,
]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def crc8(data: bytes) -> int:
    crc = 0
    for byte in data:
        crc = _CRC_TABLE[(crc ^ byte) & 0xFF]
    return crc


def build_frame(direction: str, command: int, payload: bytes, seq: int) -> bytes:
    head, start = (GET_HEAD, GET_START) if direction == "get" else (SET_HEAD, SET_START)
    body = bytes(
        [head, start, (seq >> 8) & 0xFF, seq & 0xFF, command, len(payload)]
    ) + payload
    return body + bytes([crc8(body), STOP_BYTE])


def pad_frame(frame: bytes) -> bytes:
    if len(frame) > REPORT_LENGTH:
        raise ValueError(f"frame is too long: {len(frame)}")
    return frame + bytes(REPORT_LENGTH - len(frame))


def parse_report(report: bytes) -> dict[str, Any] | None:
    data = report[1:] if report and report[0] == REPORT_ID else report
    if len(data) < 2:
        return None
    if data[0] == 0x00 and data[1] == STOP_BYTE:
        return {
            "direction": "ack",
            "command": None,
            "payload": data[2:],
            "raw": data,
            "short_ack": True,
        }
    if (data[0], data[1]) == (GET_HEAD, GET_START):
        direction = "get"
    elif (data[0], data[1]) == (SET_HEAD, SET_START):
        direction = "set"
    else:
        return None
    if len(data) < 6:
        return None
    length = data[5]
    if len(data) < 6 + length:
        return None
    payload = data[6 : 6 + length]
    crc_index = 6 + length
    crc_ok = crc_index < len(data) and data[crc_index] == crc8(data[:crc_index])
    return {
        "direction": direction,
        "command": data[4],
        "seq": (data[2] << 8) | data[3],
        "payload": payload,
        "raw": data,
        "crc_ok": crc_ok,
        "short_ack": False,
    }


def decode_signed_gain(payload: bytes) -> float:
    if len(payload) < 2:
        raise ValueError("gain payload too short")
    return struct.unpack(">h", payload[:2])[0] / 10


def encode_signed_gain(gain: float) -> bytes:
    if not -12 <= gain <= 12:
        raise ValueError(f"gain out of range: {gain}")
    return struct.pack(">h", round(gain * 10))


def decode_band(payload: bytes) -> dict[str, Any]:
    if len(payload) < 8:
        raise ValueError("band payload too short")
    pos, gain10, freq, q100, filter_type = struct.unpack(">BhHHB", payload[:8])
    return {
        "position": pos,
        "gain": gain10 / 10,
        "frequency": freq,
        "qValue": q100 / 100,
        "filterType": filter_type,
    }


def encode_band(band: dict[str, Any]) -> bytes:
    position = int(band["position"])
    gain = round(float(band["gain"]) * 10)
    frequency = int(round(float(band["frequency"])))
    q_value = int(round(float(band["qValue"]) * 100))
    filter_type = int(band["filterType"])
    return struct.pack(">BhHHB", position, gain, frequency, q_value, filter_type)


def sanitize_name(payload: bytes, preset_id: int) -> str:
    if not payload:
        return ""
    raw = payload[1:] if payload[0] == preset_id and len(payload) > 1 else payload
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        text = "".join(chr(b) for b in raw if 0x20 <= b <= 0x7E)
    return "".join(ch for ch in text if 0x20 <= ord(ch) <= 0x7E or ord(ch) > 0x9F).strip()


def band_matches(expected: dict[str, Any], actual: dict[str, Any]) -> bool:
    return (
        expected["position"] == actual["position"]
        and abs(float(expected["gain"]) - float(actual["gain"])) <= 0.11
        and abs(int(expected["frequency"]) - int(actual["frequency"])) <= 1
        and abs(float(expected["qValue"]) - float(actual["qValue"])) <= 0.011
        and int(expected["filterType"]) == int(actual["filterType"])
    )


class TinyA:
    def __init__(self, verbose: bool = False) -> None:
        infos = [
            info
            for info in hid.enumerate(VENDOR_ID, PRODUCT_ID)
            if info.get("usage_page") == 0x0C and info.get("usage") == 0x01
        ]
        if not infos:
            infos = hid.enumerate(VENDOR_ID, PRODUCT_ID)
        if not infos:
            raise RuntimeError("SNOWSKY TINY A was not found by hidapi.")
        self.info = infos[0]
        self.device = hid.device()
        self.device.open_path(self.info["path"])
        self.sequence = 0
        self.verbose = verbose
        self.events: list[dict[str, Any]] = []
        print(
            f"Connected: {self.device.get_manufacturer_string()} "
            f"{self.device.get_product_string()} (path {self.info['path']!r})"
        )

    def close(self) -> None:
        try:
            self.device.close()
        except Exception:
            pass

    def _log(self, message: str) -> None:
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")

    def _read_raw(self, timeout_ms: int) -> bytes:
        data = self.device.read(64, timeout_ms)
        return bytes(data) if data else b""

    def _drain(self) -> None:
        while True:
            raw = self._read_raw(25)
            if not raw:
                return
            parsed = parse_report(raw)
            if parsed and self.verbose:
                self._log(f"drain: {parsed}")

    def _send(self, direction: str, command: int, payload: bytes = b"") -> None:
        frame = build_frame(direction, command, payload, self.sequence)
        self.sequence = (self.sequence + 1) & 0xFFFF
        frame = pad_frame(frame)
        if self.verbose:
            self._log(f"TX {direction.upper()} 0x{command:02x} {payload.hex()} | {frame.hex()}")
        self.device.write(bytes([REPORT_ID]) + frame)

    def _get(self, command: int, payload: bytes = b"", timeout_s: float = 3.0) -> bytes:
        self._drain()
        self._send("get", command, payload)
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            raw = self._read_raw(250)
            parsed = parse_report(raw)
            if not parsed:
                continue
            if self.verbose:
                self._log(f"RX {parsed}")
            if parsed["direction"] == "get" and parsed["command"] == command:
                return parsed["payload"]
            self.events.append({"kind": "unexpected", "parsed": _jsonable(parsed)})
        raise TimeoutError(f"timeout waiting for GET 0x{command:02x}")

    def _set(
        self,
        command: int,
        payload: bytes,
        wait: bool = True,
        timeout_s: float = 3.0,
    ) -> dict[str, Any] | None:
        self._drain()
        self._send("set", command, payload)
        if not wait:
            time.sleep(0.08)
            return None
        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            raw = self._read_raw(250)
            parsed = parse_report(raw)
            if not parsed:
                continue
            if self.verbose:
                self._log(f"RX {parsed}")
            if parsed["direction"] == "ack" or (
                parsed["command"] == command
                and parsed["direction"] in ("set", "get")
            ):
                return parsed
            self.events.append({"kind": "unexpected", "parsed": _jsonable(parsed)})
        return None

    def listen(self, seconds: float) -> list[dict[str, Any]]:
        events: list[dict[str, Any]] = []
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            raw = self._read_raw(250)
            if not raw:
                continue
            parsed = parse_report(raw)
            if not parsed:
                continue
            events.append(_jsonable(parsed))
            self._log(f"unsolicited: {parsed}")
        return events

    def firmware(self) -> str:
        payload = self._get(CMD["FIRMWARE"])
        if len(payload) == 3 and all(byte <= 0x0F for byte in payload):
            return ".".join(str(byte) for byte in payload)
        return payload.decode("ascii", errors="replace").replace("\x00", "")

    def count(self) -> int:
        payload = self._get(CMD["PEQ_COUNT"])
        if not payload:
            raise ValueError("empty EQ count reply")
        return payload[0]

    def active_preset(self) -> int:
        payload = self._get(CMD["PEQ_PRE"])
        if len(payload) == 1:
            return payload[0]
        if len(payload) >= 2:
            return struct.unpack(">H", payload[:2])[0]
        raise ValueError("empty preset reply")

    def set_preset(self, preset_id: int, timeout_s: float = 15.0) -> dict[str, Any]:
        ack = self._set(CMD["PEQ_PRE"], bytes([preset_id]), wait=True, timeout_s=3.0)
        deadline = time.monotonic() + timeout_s
        last = None
        while time.monotonic() < deadline:
            time.sleep(0.35)
            try:
                last = self.active_preset()
            except TimeoutError:
                continue
            if last == preset_id:
                return {"acknowledged": ack is not None, "confirmed": True, "active": last}
        return {"acknowledged": ack is not None, "confirmed": False, "active": last}

    def global_gain(self) -> float:
        payload = self._get(CMD["GLOBAL_GAIN"])
        return decode_signed_gain(payload)

    def band(self, position: int) -> dict[str, Any]:
        payload = self._get(CMD["PEQ_PARAMS"], bytes([position]))
        return decode_band(payload)

    def name(self, preset_id: int) -> dict[str, str]:
        payload = self._get(CMD["PEQ_NAME"], bytes([preset_id]))
        return {"text": sanitize_name(payload, preset_id), "hex": payload.hex()}

    def volume(self) -> int:
        payload = self._get(CMD["VOLUME"])
        if not payload:
            raise ValueError("empty volume reply")
        return payload[0]

    def uac_version(self) -> int:
        payload = self._get(CMD["UAC_VERSION"])
        if not payload:
            raise ValueError("empty UAC reply")
        return payload[0]

    def write_band(self, band: dict[str, Any]) -> None:
        self._set(CMD["PEQ_PARAMS"], encode_band(band), wait=False)

    def write_global_gain(self, gain: float) -> None:
        self._set(CMD["GLOBAL_GAIN"], encode_signed_gain(gain), wait=True)
        time.sleep(0.08)

    def save(self, preset_id: int) -> dict[str, Any]:
        ack = self._set(CMD["PEQ_SAVE"], bytes([preset_id]), wait=True, timeout_s=4.0)
        events = self.listen(12.0)
        return {"ack": _jsonable(ack), "unsolicited": events}

    def capture_preset(self, preset_id: int, count: int | None = None) -> dict[str, Any]:
        switch = self.set_preset(preset_id)
        if not switch["confirmed"]:
            raise RuntimeError(f"could not confirm preset {preset_id}: {switch}")
        count = count if count is not None else self.count()
        bands = [self.band(i) for i in range(count)]
        return {
            "id": preset_id,
            "name": self.name(preset_id),
            "globalGain": self.global_gain(),
            "bands": bands,
        }


def _jsonable(value: Any) -> Any:
    if isinstance(value, bytes):
        return value.hex()
    if isinstance(value, dict):
        return {key: _jsonable(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_jsonable(item) for item in value]
    return value


def write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(_jsonable(data), indent=2) + "\n")
    print(f"Wrote {path}")


def summarize_preset(preset: dict[str, Any]) -> None:
    print(f"Preset {preset['id']} name={preset['name']['text']!r} globalGain={preset['globalGain']:+.1f} dB")
    for band in preset["bands"]:
        print(
            f"  band {band['position'] + 1:02d}: "
            f"gain={band['gain']:+.1f} freq={band['frequency']} Hz "
            f"Q={band['qValue']:.2f} type={band['filterType']}"
        )


def compare_preset(expected: dict[str, Any], actual: dict[str, Any]) -> list[str]:
    problems: list[str] = []
    if expected["name"]["text"] != actual["name"]["text"]:
        problems.append(
            f"name expected {expected['name']['text']!r}, got {actual['name']['text']!r}"
        )
    if abs(float(expected["globalGain"]) - float(actual["globalGain"])) > 0.11:
        problems.append(
            f"globalGain expected {expected['globalGain']}, got {actual['globalGain']}"
        )
    if len(expected["bands"]) != len(actual["bands"]):
        problems.append(f"band count expected {len(expected['bands'])}, got {len(actual['bands'])}")
    for exp, act in zip(expected["bands"], actual["bands"]):
        if not band_matches(exp, act):
            problems.append(f"band {exp['position']} expected {exp}, got {act}")
    return problems


def cmd_backup(args: argparse.Namespace) -> int:
    device = TinyA(verbose=args.verbose)
    try:
        firmware = device.firmware()
        count = device.count()
        volume = device.volume()
        uac = device.uac_version()
        presets = {}
        for preset_id in args.presets:
            captured = device.capture_preset(preset_id, count)
            presets[str(preset_id)] = captured
            summarize_preset(captured)
        # Keep the user's currently active/known-good preset selected at the end.
        if args.end_preset is not None:
            end = device.set_preset(args.end_preset)
            print(f"End preset {args.end_preset}: {end}")
        backup = {
            "capturedAt": now_iso(),
            "firmware": firmware,
            "eqCount": count,
            "volume": volume,
            "uacVersion": uac,
            "presets": presets,
        }
        write_json(Path(args.out), backup)
        return 0
    finally:
        device.close()


def load_backup(path: str) -> dict[str, Any]:
    return json.loads(Path(path).read_text())


def cmd_prepare_test(args: argparse.Namespace) -> int:
    device = TinyA(verbose=args.verbose)
    try:
        firmware = device.firmware()
        baseline = device.capture_preset(args.preset)
        summary_before = copy.deepcopy(baseline)
        summarize_preset(baseline)
        target_index = args.band - 1
        if not 0 <= target_index < len(baseline["bands"]):
            raise ValueError(f"band index {args.band} is out of range")
        old_gain = float(baseline["bands"][target_index]["gain"])
        new_gain = round(max(-12.0, min(12.0, old_gain + args.delta)), 1)
        if abs(new_gain - old_gain) < 0.05:
            raise ValueError("delta would not change the gain")
        test_preset = copy.deepcopy(baseline)
        test_preset["bands"][target_index]["gain"] = new_gain
        device.write_band(test_preset["bands"][target_index])
        time.sleep(0.35)
        readback = device.band(target_index)
        print(f"Test change: band {args.band} gain {old_gain:+.1f} -> {new_gain:+.1f} dB; readback {readback}")
        if not band_matches(test_preset["bands"][target_index], readback):
            raise RuntimeError("band write readback did not match before save")
        save_info = device.save(args.preset)
        print(f"Save response: ack={save_info['ack']} unsolicited={len(save_info['unsolicited'])}")
        state = {
            "createdAt": now_iso(),
            "firmware": firmware,
            "preset": args.preset,
            "bandIndex": target_index,
            "bandNumber": args.band,
            "oldGain": old_gain,
            "newGain": new_gain,
            "baseline": baseline,
            "expected": test_preset,
            "save": save_info,
        }
        write_json(Path(args.state_out), state)
        print(
            "NEXT: physically unplug and replug the TINY A, then run "
            f"verify-test --state {args.state_out}"
        )
        return 0
    finally:
        device.close()


def cmd_verify_test(args: argparse.Namespace) -> int:
    state = json.loads(Path(args.state).read_text())
    expected = state["expected"]
    device = TinyA(verbose=args.verbose)
    try:
        active = device.active_preset()
        print(f"After replug: active preset={active}, firmware={device.firmware()}")
        # Read the saved slot, not whatever working-copy context boot happened
        # to leave active.
        current = device.capture_preset(state["preset"])
        problems = compare_preset(expected, current)
        print(f"Post-replug test state matches expected: {not problems}")
        if problems:
            for problem in problems:
                print(f"  MISMATCH: {problem}")
            print("SAVE VERIFICATION: FAILED")
            return 2
        print("SAVE VERIFICATION: PASSED — the test change survived a physical replug.")
        return 0
    finally:
        device.close()


def cmd_restore(args: argparse.Namespace) -> int:
    backup = load_backup(args.backup)
    original = backup["presets"][str(args.preset)]
    device = TinyA(verbose=args.verbose)
    try:
        print(f"Restoring preset {args.preset} from {args.backup}")
        selected = device.set_preset(args.preset)
        print(f"set_preset({args.preset}): {selected}")
        if not selected["confirmed"]:
            raise RuntimeError(f"could not confirm preset {args.preset} before restoring")
        # Some high-Q values read back 0.02 higher than the value written.
        # Iteratively compensate the write value so the *readback* matches the
        # original backup, then verify the final state.
        candidates = [copy.deepcopy(band) for band in original["bands"]]
        actual_bands: list[dict[str, Any]] = []
        for attempt in range(4):
            for band in candidates:
                device.write_band(band)
                time.sleep(0.04)
            time.sleep(0.25)
            actual_bands = [device.band(i) for i in range(len(original["bands"]))]
            corrections = 0
            for index, (target, actual) in enumerate(zip(original["bands"], actual_bands)):
                q_error = float(target["qValue"]) - float(actual["qValue"])
                if abs(q_error) > 0.005:
                    new_q = round(float(candidates[index]["qValue"]) + q_error, 2)
                    if 0.25 <= new_q <= 8:
                        candidates[index]["qValue"] = new_q
                        corrections += 1
            if corrections == 0:
                break
            print(f"Q compensation pass {attempt + 1}: {corrections} band(s) adjusted")
        device.write_global_gain(original["globalGain"])
        time.sleep(0.25)
        actual = {
            "id": args.preset,
            "name": device.name(args.preset),
            "globalGain": device.global_gain(),
            "bands": [device.band(i) for i in range(len(original["bands"]))],
        }
        problems = compare_preset(original, actual)
        print(f"Restore readback matches backup: {not problems}")
        if problems:
            for problem in problems:
                print(f"  MISMATCH: {problem}")
            return 2
        save_info = device.save(args.preset)
        print(f"Restore save response: ack={save_info['ack']} unsolicited={len(save_info['unsolicited'])}")
        print(
            "NEXT: physically unplug and replug the TINY A, then run "
            f"verify-restored --backup {args.backup}"
        )
        return 0
    finally:
        device.close()


def cmd_verify_restored(args: argparse.Namespace) -> int:
    backup = load_backup(args.backup)
    device = TinyA(verbose=args.verbose)
    try:
        print(f"After restore replug: active preset={device.active_preset()}, firmware={device.firmware()}")
        all_ok = True
        presets = args.presets or list(USER_PRESETS)
        for preset_id in presets:
            expected = backup["presets"][str(preset_id)]
            # Switching to the target makes sure we are reading its committed slot.
            selected = device.set_preset(preset_id)
            if not selected["confirmed"]:
                print(f"Preset {preset_id} could not be selected: {selected}")
                all_ok = False
                continue
            actual = {
                "id": preset_id,
                "name": device.name(preset_id),
                "globalGain": device.global_gain(),
                "bands": [device.band(i) for i in range(len(expected["bands"]))],
            }
            problems = compare_preset(expected, actual)
            print(f"Preset {preset_id} switch={selected} matches backup: {not problems}")
            for problem in problems:
                print(f"  MISMATCH: {problem}")
            all_ok = all_ok and not problems
        # Leave the unit on the current/original curve slot.
        device.set_preset(args.end_preset)
        print("RESTORE VERIFICATION: PASSED" if all_ok else "RESTORE VERIFICATION: FAILED")
        return 0 if all_ok else 2
    finally:
        device.close()


def cmd_show(args: argparse.Namespace) -> int:
    device = TinyA(verbose=args.verbose)
    try:
        if args.preset is not None:
            captured = device.capture_preset(args.preset)
        else:
            preset_id = device.active_preset()
            captured = {
                "id": preset_id,
                "name": device.name(preset_id),
                "globalGain": device.global_gain(),
                "bands": [device.band(i) for i in range(device.count())],
            }
        print(json.dumps(_jsonable({"firmware": device.firmware(), "preset": captured}), indent=2))
        return 0
    finally:
        device.close()


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verbose", action="store_true", help="print every frame")
    sub = parser.add_subparsers(dest="command", required=True)

    backup = sub.add_parser("backup", help="dump user presets")
    backup.add_argument("--out", required=True)
    backup.add_argument("--presets", nargs="+", type=int, default=list(USER_PRESETS))
    backup.add_argument("--end-preset", type=int, default=162)
    backup.set_defaults(func=cmd_backup)

    show = sub.add_parser("show", help="print one preset or the current state")
    show.add_argument("--preset", type=int)
    show.set_defaults(func=cmd_show)

    prepare = sub.add_parser("prepare-test", help="apply a test change and send SAVE 0x19")
    prepare.add_argument("--preset", type=int, required=True)
    prepare.add_argument("--band", type=int, default=1, help="1-based band number")
    prepare.add_argument("--delta", type=float, default=0.1, help="gain delta in dB")
    prepare.add_argument("--state-out", required=True)
    prepare.set_defaults(func=cmd_prepare_test)

    verify = sub.add_parser("verify-test", help="verify the saved change after a replug")
    verify.add_argument("--state", required=True)
    verify.set_defaults(func=cmd_verify_test)

    restore = sub.add_parser("restore", help="restore one preset from backup and save it")
    restore.add_argument("--backup", required=True)
    restore.add_argument("--preset", type=int, required=True)
    restore.set_defaults(func=cmd_restore)

    verify_restored = sub.add_parser("verify-restored", help="verify all slots after the restore replug")
    verify_restored.add_argument("--backup", required=True)
    verify_restored.add_argument("--presets", nargs="+", type=int)
    verify_restored.add_argument("--end-preset", type=int, default=162)
    verify_restored.set_defaults(func=cmd_verify_restored)

    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        return int(args.func(args))
    except Exception as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
