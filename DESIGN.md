# Tiny Control design direction

## Design Read

Reading this as: a local WebHID instrument panel for TINY A owners on desktop Chrome or Edge, in a printed bench-manual visual language, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

This is a working tool first. The welcome state explains the one action available, and the connected state is built around the decisions that change the dongle: which preset is being edited, what the predicted curve looks like, which values differ from the device, and whether the next step is Apply or Save.

## Identity

The look borrows from audio test gear and printed calibration sheets, not from SaaS dashboards. Warm paper stock, near-black ink, serif display type, and a single copper signal color give the page a point of view that still works with the logo and product name removed.

The page deliberately avoids the previous default treatment: colored radial glows, gradient text, glass panels, pill clusters, floating cards, and a three-card feature grid.

## Theme

Light only. The app sits beside other desktop windows for short editing sessions in normal room light, so a high-key paper surface keeps every value legible and avoids the fashion-dark control-panel default. `color-scheme: light` keeps native controls and scrollbars consistent.

## Palette

| Token | Value | Job |
| --- | --- | --- |
| `--paper` | `#F4F0E6` | Page ground; warm neutral, not sterile white |
| `--surface` | `#FAF7EF` | Working panels and fields, one step above the page |
| `--paper-deep` | `#EBE5D7` | Inset chart field, specimen plate, hover ground |
| `--ink` | `#1B1A17` | Primary text and the one primary button fill |
| `--ink-2` | `#45423B` | Body copy |
| `--muted` | `#625E54` | Secondary labels and helper copy |
| `--line` | `#D3CBBB` | Structural hairlines only |
| `--line-strong` | `#8E8573` | Panel borders and hairline emphasis |
| `--field-border` | `#857C6A` | Control boundaries on surface and paper-deep |
| `--accent` | `#A8451B` | The live signal: response curve, selected band, slider fill, focus, warning confirmation, and the product name accent |
| `--ok` | `#2D5A3F` | Connected state, paired with text |
| `--warn` | `#7A4310` | Guardrail emphasis, paired with text |
| `--danger` | `#9C2929` | Error state, paired with text |

Checked text pairs: ink on paper 15.29:1, body ink on paper 8.81:1, muted on paper 5.68:1, muted on surface 6.04:1, muted on paper-deep 5.15:1, white on accent 5.95:1, accent on paper 5.22:1, field-border on surface 3.85:1 and on paper-deep 3.29:1 (non-text boundaries).

## Typography

- Display and section headings: `"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`. The bookish serif gives the app the voice of an audio manual and keeps headings from reading like a generated SaaS page.
- Interface and body: `"Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif`. The stack uses common system faces to stay readable at small sizes without a web font request.
- Numbers, protocol values, and log data: `"SFMono-Regular", "Cascadia Mono", "Courier New", ui-monospace, monospace`. Tabular figures keep values aligned while editing.

No uppercase, wide-tracked eyebrow labels. Labels use sentence case. The welcome product name takes the single copper text accent; state copy keeps its literal words and is not carried by color alone.

## Layout and Rhythm

- Welcome: an asymmetric cover, with the action and the real device picture side by side, then one specification list. There are no invented features or marketing sections.
- Connected: one device line, then a large EQ workbench with a narrow output rail. The preset picker and apply/save flow sit at the top of the workbench; the curve, gain, and ten bands follow. Volume and UAC share one rail instead of competing cards.
- The output rail sticks beside the editor on wide screens so volume and UAC stay reachable while scanning bands. It unsticks and reflows before it can squash the editor.
- Mobile is a separate composition: stacked cover, full-width actions, two-column band fields, one-column output rail, and a contained horizontal scroll for the plot with a visible hint.
- Panels use a 3px radius and a single hairline. Inputs use 4px. Only the modal carries a shadow, because it is the one surface lifted above a modal backdrop.

## Components and States

- Buttons are flat rectangles with ordinary hover, active, disabled, and focus states. Disabled controls keep muted text on paper-deep instead of fading below text contrast. The primary button is ink, not copper; copper stays reserved for the live signal and confirmation of risky actions.
- Band selection is a native button with `aria-pressed`, not a clickable row wrapper. Inputs and selects stay native.
- Status dots appear only for the real WebHID connection state and never glow or pulse. The busy spinner appears only while an operation is running.
- The screen has distinct loading, empty-log, unsupported-browser, failed-read, read-only preset, dirty edit, and clean states. Each names what happened and the next available action.
- Copy uses literal device language. No fabricated metrics, people, testimonials, or features.

## Motion

Hover, focus, and press color changes only. The only looping motion is the busy spinner while a device operation is in progress. Non-essential transitions stop under `prefers-reduced-motion: reduce`. Nothing is scroll-revealed or animated on load. The slider track uses a hard-stop fill to show the current value, not a decorative gradient.

## Assets

`web/public/tiny-a.png` is the real SNOWSKY TINY A product image from the official FiiO Control web client assets. It is used on the welcome cover with intrinsic dimensions and high fetch priority. The wordmark is text only; no new logo, avatar, or illustration was invented.
