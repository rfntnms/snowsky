# Using Tiny Control

Tiny Control is a local WebHID control panel for the SNOWSKY TINY A USB DAC and headphone amplifier. It replaces the device-control part of FiiO Control Web. It has no backend, account, or cloud sync.

## What you need

- Desktop Chrome 89+ or Edge 89+. WebHID is not available in Safari, Firefox, or mobile browsers.
- The SNOWSKY TINY A connected over USB-C.
- The app served from `https://` or a loopback address (`http://127.0.0.1` or `localhost`). WebHID requires a secure context.
- FiiO Control and any other tab or program using the dongle closed before you connect.

## Run the app

From the repository root:

```sh
cd web
npm install
npm run dev
```

Open <http://127.0.0.1:5173/> in desktop Chrome or Edge.

For a production bundle:

```sh
cd web
npm run build
npm run preview
```

Open <http://127.0.0.1:4173/>.

## Connect and edit

1. Click **Connect TINY A** and pick the dongle in the browser dialog. If the app cannot open the device, close FiiO Control or any other tab using the TINY A and try again.
2. Choose a preset from the **Preset** list. Factory presets, Close EQ, and any unrecognized preset are read-only. Select **User 1**, **User 2**, or **User 3** to enable the EQ editor.
3. Edit the EQ. Choose a filter for each band (Peak, Low shelf, High shelf, Band pass, Low pass, High pass, or All pass), then set frequency, gain, and Q. Bands accept 20 Hz to 20 kHz, -12 dB to +12 dB gain, and Q 0.25 to 8. The global gain slider also runs from -12 dB to +12 dB. The chart redraws from the draft values as you edit.
4. Click **Apply changes** to write the changed bands and global gain to the dongle's RAM. Tiny Control reads the values back and reports a mismatch if the device did not accept them.
5. Click **Save to flash** to store the applied state in the selected user preset. The button is disabled while edits are pending, so apply first. After saving, wait a few seconds and replug the dongle to confirm the preset survived.
6. Move the **Volume** slider and click **Set volume** to change hardware volume from 0 to 60. The app reads the value back after each change.
7. UAC mode is shown in the same panel. Tiny Control reads the current mode. Switching it is experimental and guarded by a confirmation, as described under [Limits and safety](#limits-and-safety).
8. Click **Export JSON** to download a snapshot of the current device state, including firmware, preset, bands, global gain, volume, UAC version, and preset names.
9. Open **HID log** at the bottom of the page to inspect every frame sent and received in the session. **Copy log** copies the log for a problem report.

Selecting another preset, clicking **Reload**, or disconnecting with unsaved edits opens a confirmation dialog. Confirming discards the draft. The app then switches the preset, reloads the device state, or closes the connection.

## Limits and safety

- Factory presets, Close EQ, and unrecognized presets are read-only. Editing is enabled only after you select User 1, User 2, or User 3.
- Save requires Apply first. The button stays disabled while the draft has unsaved changes, so flash receives the state that was just read back.
- UAC mode is read from the device. Switching it is experimental on TINY A firmware `1.3.0`: the official web client uses command `0x20` for other FiiO models, and a UAC 1.0 re-enumeration may remove the vendor HID control channel. Audio pauses during the switch. If the device disappears, replug it. If the HID channel is still missing, restore UAC 2.0 from the FiiO Android app. The app requires you to check the confirmation box before it sends the switch. This write was not exercised during validation.
- The HID control channel has no authentication. Any page or local process that can open the HID interface, or any WebHID page you grant access to, can rewrite the PEQ. Treat the dongle as a trusted local USB peripheral and only run code you trust.
- The app does not update firmware, reset to factory settings, rename presets, or control LEDs or channel balance.

## Troubleshooting

**The device list looks empty or Connect is disabled.** Click inside the device list to select the TINY A row. On macOS, the WebHID chooser can look empty to accessibility tools until it is clicked; FiiO's official chooser behaved the same way.

**The app cannot open the device.** Close FiiO Control, other browser tabs, and any native tool using the TINY A. Then click Connect again.

**The page says WebHID is unsupported.** Use desktop Chrome or Edge and open the app from `https://` or a loopback address.

**A write reports a mismatch.** Wait a moment and click **Reload** to read the current state. Confirm that the selected preset is User 1, User 2, or User 3. Preset switches can take several seconds, so read again before retrying.

**The device disappears after a UAC switch.** Replug the dongle. If the HID control channel is still missing, restore UAC 2.0 from the FiiO Android app.

**The dongle was replugged.** Reconnect in the app after it enumerates again.

**A saved preset did not survive a replug.** Wait a few seconds, replug the dongle, and read the preset again. Save persistence passed on firmware 1.3.0; other firmware versions still need testing.

## Good to know

- The TINY A is a USB-only device. It has no Bluetooth control channel.
- The control channel uses HID Report ID 7. The first byte of an `inputreport` event is the FIIO frame, not the report ID.
- Preset `10` can appear after an edit. It is the dongle's working-copy context, not a lost preset. The app keeps the selected user preset as the edit target.
- High-Q values can read back about `0.02` above the value written. The app accepts this firmware rounding with a tolerance of `0.031`.

## Verified behavior

The [validation record](live-validation.md) lists what was observed on the reference TINY A, including the exact commands, readback values, and the save/replug test. Results for other firmware versions and operating systems are still needed.
