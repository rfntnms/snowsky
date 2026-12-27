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
6. Select a user preset and click **Rename preset** to change its name. Only letters, digits, and underscores are kept, up to 8 characters. The app writes the name directly to the dongle and reads it back.
7. Click **Import JSON** for a Tiny Control export or **Import SquigLink** for SquigLink parametric text. Both load bands and global gain into the draft and are available when there are no pending draft edits. Review the values, then click **Apply changes**. Neither writes the dongle.
8. Move the **Volume** slider and click **Set volume** to change hardware volume from 0 to 60. The app reads the value back after each change.
9. UAC mode is shown in the same panel. Tiny Control reads the current mode and can switch it after you confirm. Switching re-enumerates the dongle and interrupts audio; reconnect after the new USB PID appears. See [Limits and safety](#limits-and-safety).
10. Click **Export JSON** to download a schema version 1 snapshot of the current device state, including firmware, preset, bands, global gain, volume, UAC version, and preset names. See [Preset files](#preset-files).
11. Open **HID log** at the bottom of the page to inspect every frame sent and received in the session. **Copy log** copies the log for a problem report.

Selecting another preset, clicking **Reload**, or disconnecting with unsaved edits opens a confirmation dialog. Confirming discards the draft. The app then switches the preset, reloads the device state, or closes the connection.

## Limits and safety

- Factory presets, Close EQ, and unrecognized presets are read-only. Editing is enabled only after you select User 1, User 2, or User 3.
- Save requires Apply first. The button stays disabled while the draft has unsaved changes, so flash receives the state that was just read back.
- Applied RAM changes survive user and factory preset switches. **Reload** discards only draft edits and reads the current RAM state; replug the dongle to discard applied changes that were not saved.
- Preset names use up to eight ASCII letters, digits, or underscores. Existing stored names may contain other characters from other apps, but a rename through this app normalizes the name to that set.
- **Import JSON** and **Import SquigLink** validate their formats and replace only the draft. Neither writes or saves the dongle, and both are disabled while the draft has unsaved edits.
- UAC switching is verified on TINY A firmware `1.3.0`. UAC 1.0 appears as USB PID `0x0146`, and UAC 2.0 returns to `0x0147`. The HID control channel remained available in both modes on the reference unit, but audio pauses and the app disconnects during the switch, so reconnect after the new PID appears. If the dongle does not come back, replug it. If control still fails, restore UAC 2.0 from the FiiO Android app. The app requires you to check the confirmation box before it sends the switch. Other firmware versions have not been tested.
- The HID control channel has no authentication. Any page or local process that can open the HID interface, or any WebHID page you grant access to, can rewrite the PEQ. Treat the dongle as a trusted local USB peripheral and only run code you trust.
- The app does not update firmware, reset to factory settings, or control LEDs or channel balance.

## Preset files

### Tiny Control JSON

**Export JSON** downloads the current state with schema version `1`. **Import JSON** accepts a JSON file only when its `app` field is `"Tiny Control"`. Older exports without `schemaVersion` are treated as version `1`. The required fields are:

| Field | Rule |
| --- | --- |
| `app` | Must be `"Tiny Control"`. |
| `schemaVersion` | Optional. If present, must be `1`. |
| `globalGain` | Number from -12 to +12 dB. |
| `bands` | Exactly the current device's band count, which is 10 on TINY A firmware 1.3.0. |
| `bands[].position` | Zero-based band index and must match the array position. |
| `bands[].gain` | Number from -12 to +12 dB. |
| `bands[].frequency` | Number from 20 to 20000 Hz. |
| `bands[].qValue` | Number from 0.25 to 8. |
| `bands[].filterType` | Integer: 0 Peak, 1 Low shelf, 2 High shelf, 3 Band pass, 4 Low pass, 5 High pass, 6 All pass. |

The export also contains `exportedAt`, device information, firmware, preset IDs and labels, volume, UAC version, and preset names. Import uses only `globalGain` and `bands` and ignores those informational fields. FiiO PEQ XML is not accepted. A minimal import file looks like this:

```json
{
  "app": "Tiny Control",
  "schemaVersion": 1,
  "globalGain": 7,
  "bands": [
    { "position": 0, "gain": 3.7, "frequency": 15000, "qValue": 3.81, "filterType": 0 },
    { "position": 1, "gain": 0.7, "frequency": 21, "qValue": 5.41, "filterType": 0 },
    { "position": 2, "gain": -2.4, "frequency": 98, "qValue": 0.49, "filterType": 0 },
    { "position": 3, "gain": -7.5, "frequency": 13000, "qValue": 6.82, "filterType": 0 },
    { "position": 4, "gain": 5.8, "frequency": 7000, "qValue": 2.9, "filterType": 0 },
    { "position": 5, "gain": -0.9, "frequency": 160, "qValue": 2.8, "filterType": 0 },
    { "position": 6, "gain": 2.2, "frequency": 530, "qValue": 0.7, "filterType": 0 },
    { "position": 7, "gain": -2.9, "frequency": 5500, "qValue": 4.81, "filterType": 0 },
    { "position": 8, "gain": -3.1, "frequency": 7100, "qValue": 0.4, "filterType": 0 },
    { "position": 9, "gain": -5.6, "frequency": 9100, "qValue": 6.22, "filterType": 0 }
  ]
}
```

### SquigLink text files

**Import SquigLink** accepts the parametric filter text used by SquigLink, AutoEq, and Equalizer APO. The `Preamp:` line becomes global gain, rounded to 0.1 dB. An example is:

```text
Preamp: -1.9803 dB
Filter 1: ON PK Fc 21 Hz Gain 0.7 dB Q 5.4
Filter 2: ON PK Fc 98 Hz Gain -2.4 dB Q 0.5
Filter 3: ON PK Fc 160 Hz Gain -0.9 dB Q 2.8
Filter 4: ON PK Fc 530 Hz Gain 2.2 dB Q 0.7
Filter 5: ON PK Fc 5500 Hz Gain -2.9 dB Q 4.8
Filter 6: ON PK Fc 7000 Hz Gain 5.8 dB Q 2.9
Filter 7: ON PK Fc 7100 Hz Gain -3.1 dB Q 0.4
Filter 8: ON PK Fc 9100 Hz Gain -5.6 dB Q 6.2
Filter 9: ON PK Fc 13000 Hz Gain -7.5 dB Q 6.8
Filter 10: ON PK Fc 15000 Hz Gain 3.7 dB Q 3.8
```

- `PK`, `PEAK`, `MODAL`, and `PEQ` map to Peak. `LS`, `LSC`, and `LSQ` map to Low shelf. `HS`, `HSC`, and `HSQ` map to High shelf. Other filter types are rejected.
- `OFF` filters are skipped. Missing band positions are filled with flat Peak bands at 31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, and 16000 Hz.
- If Q is omitted, Peak filters default to 1.41 and shelf filters to 0.71. If Preamp is omitted, global gain starts at 0 dB.
- A file with more enabled filters than the device has bands is rejected. Values outside the app's ranges are rejected.
- Only `Preamp`, `Filter`, blank lines, and `#` comments are accepted. `GraphicEQ` text and unsupported filter types are not imported.

Import fills the draft only. Review the bands and global gain, then click **Apply changes** to write the dongle.

## Troubleshooting

**The device list looks empty or Connect is disabled.** Click inside the device list to select the TINY A row. On macOS, the WebHID chooser can look empty to accessibility tools until it is clicked; FiiO's official chooser behaved the same way.

**The app cannot open the device.** Close FiiO Control, other browser tabs, and any native tool using the TINY A. Then click Connect again.

**The page says WebHID is unsupported.** Use desktop Chrome or Edge and open the app from `https://` or a loopback address.

**A write reports a mismatch.** Wait a moment and click **Reload** to read the current state. Confirm that the selected preset is User 1, User 2, or User 3. Preset switches can take several seconds, so read again before retrying.

**Applied changes still show after switching presets.** Preset switches do not reload the saved preset. Replug the dongle to load the saved state, or save the current state to flash first.

**Import JSON or Import SquigLink is disabled.** Select User 1, User 2, or User 3. Apply or discard the current draft edits before importing another file.

**A SquigLink file is rejected.** Check the error line. The importer accepts Peak, Low shelf, and High shelf filters from the parametric text format. It does not accept `GraphicEQ` text, other filter types, or more filters than the device has bands.

**A rename removes punctuation.** The app accepts only ASCII letters, digits, and underscores for preset names. Stored names from other apps can still be displayed with other characters.

**The app disconnects after a UAC switch.** This is expected: the dongle re-enumerates with a new PID (UAC 1.0 `0x0146`, UAC 2.0 `0x0147`). Click **Connect TINY A** and choose it again. If the dongle does not come back, replug it. If the HID control channel is still missing, restore UAC 2.0 from the FiiO Android app.

**The dongle was replugged.** Reconnect in the app after it enumerates again.

**A saved preset did not survive a replug.** Wait a few seconds, replug the dongle, and read the preset again. Save persistence passed on firmware 1.3.0; other firmware versions still need testing.

## Good to know

- The TINY A is a USB-only device. It has no Bluetooth control channel.
- The control channel uses HID Report ID 7. The first byte of an `inputreport` event is the FIIO frame, not the report ID.
- Preset `10` can appear after an edit. It is the dongle's working-copy context, not a lost preset. The app keeps the selected user preset as the edit target.
- High-Q values can read back about `0.02` above the value written. The app accepts this firmware rounding with a tolerance of `0.031`.

## Verified behavior

The [validation record](live-validation.md) lists what was observed on the reference TINY A, including the exact commands, readback values, and the save/replug test. Results for other firmware versions and operating systems are still needed.
