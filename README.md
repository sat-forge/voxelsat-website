# VoxelSat

**A small, friendly CubeSat mission designer.** Pick a standard 1U–12U frame, choose a payload and core bus systems, watch mass and power budgets update live, and export a mission brief.

![VoxelSat CubeSat designer on desktop](docs/screenshots/desktop.png)

VoxelSat is a dependency-free static website: plain HTML, CSS and JavaScript, with fonts bundled locally. There is no account, build step, backend or tracking.

## What it does cry about it

- **Frame sizes:** 1U, 2U, 3U, 6U and 12U standard CubeSat envelopes from the CubeSat Design Specification (CDS Rev. 14.1), with dimensions and mass allowances shown inline.
- **Mission profile:** mission name, mission type, and target orbit.
- **Payload:** Earth imaging camera, RF spectrum sensor, space science instrument, technology demonstrator, or none.
- **Core systems:** command & data handling, electrical power, communications, attitude control, and structure & thermal — each can be toggled on or off.
- **Live preview:** an illustrative CSS-3D CubeSat that reshapes with the selected frame, shows the camera port only when an imaging camera is selected, and can be rotated by dragging or with the arrow keys (Home resets the view). The model is fitted for display and is **not to scale**.
- **Budget check:** estimated mass against the frame allowance and estimated load against the solar estimate. The UI calls out *On track*, *Tight margin*, and *Over budget* states and suggests what to change.
- **Autosave:** the design is kept in this browser's `localStorage`, so a refresh restores it. Pending edits are flushed when the page is hidden or closed.
- **Mission brief:** open the export dialog to download the design as JSON, copy a Markdown summary, or print/save a one-page PDF brief.
- **Responsive and accessible:** layouts for phone, tablet and desktop; keyboard-friendly controls; reduced-motion support; labelled fields and live status messages.

![VoxelSat mission brief dialog](docs/screenshots/mission-brief.png)

## Run locally

No install or build step is needed. Either open `index.html` directly, or serve the folder so browser clipboard and download features behave like a normal site:

```powershell
# from the project root
python -m http.server 4173
```

Then open <http://localhost:4173>.

Any static host works — the site is just `index.html`, `styles.css`, `app.js` and `assets/`.

## How the estimates work

VoxelSat is a **concept-planning toy**, not a flight design tool. The numbers are deliberately simple so the trade-offs are easy to see.

### Frames

| Frame | Dimensions (W × D × H) | Mass allowance | Solar estimate |
| --- | --- | --- | --- |
| 1U | 100 × 100 × 113.5 mm | 2 kg | 2.0 W |
| 2U | 100 × 100 × 227 mm | 4 kg | 4.0 W |
| 3U | 100 × 100 × 340.5 mm | 6 kg | 6.0 W |
| 6U | 226.3 × 100 × 366 mm | 12 kg | 12.0 W |
| 12U | 226.3 × 226.3 × 366 mm | 24 kg | 24.0 W |

Dimensions and mass allowances follow the 1U–12U envelopes and limits in Cal Poly's **CubeSat Design Specification, Rev. 14.1**. Solar generation is a planning placeholder: **2 W per U**, orbit-average.

### Subsystems

| Subsystem | Mass | Power |
| --- | --- | --- |
| Command & data handling | 0.20 kg | 0.5 W |
| Electrical power | 0.25 kg | 0.3 W |
| Communications | 0.20 kg | 0.8 W |
| Attitude control | 0.40 kg | 0.9 W |
| Structure & thermal | 0.35 kg + 0.10 kg per U | 0.2 W |

### Payloads

| Payload | Mass | Power |
| --- | --- | --- |
| Earth imaging camera | 0.55 kg | 1.0 W |
| RF spectrum sensor | 0.40 kg | 0.9 W |
| Space science instrument | 0.50 kg | 1.2 W |
| Technology demonstrator | 0.30 kg | 0.7 W |
| No payload (bus only) | 0 kg | 0 W |

### Rules

- **Estimated mass** = selected subsystems + payload.
- **Estimated load** = selected subsystems + payload.
- **Mass allowance** = 2 kg × frame units.
- **Solar estimate** = 2 W × frame units.
- A budget is **tight** at 85% or more of its limit, and **over** above 100%.
- An **empty build** (all systems off and no payload) gets a neutral “Empty build” status rather than a misleading “On track”.

These figures are illustrative averages, not a bill of materials. A real mission needs proper structural, thermal, electrical, regulatory and launch-provider analysis.

The payload and subsystem catalogue is deliberately small. As a result, 6U and 12U builds usually show wide margins — think of that spare capacity as room for instruments this toy doesn't model, not as a real mass or power reserve. Structure & thermal represents the frame itself and can be left on as the baseline.

## Project structure

```text
.
├─ index.html                 # Page, content, SVG icon sprite, dialogs and print sheet
├─ styles.css                 # Design system, 3D CubeSat model, responsive + print styles
├─ app.js                     # State, budget maths, preview, persistence and export logic
├─ assets/
│  ├─ favicon.svg
│  └─ fonts/                  # Bundled woff2 fonts + their SIL OFL licences
├─ docs/screenshots/          # Reference screenshots used in this README
└─ README.md
```

## Privacy and persistence

- The current design is stored under the `voxelsat.design.v1` key in `localStorage`.
- Nothing is uploaded; there are no network requests, analytics or third-party scripts at runtime.
- **Start over** asks for confirmation, then returns to the default 3U / Aurora-1 setup and replaces the saved draft.
- **Download JSON**, **Copy summary** and **Print / save PDF** all work entirely in the browser.
- The JSON export includes the mission, frame, payload, selected subsystems, budget breakdown and the planning assumptions.

## Browser support

Built for current evergreen browsers (Chrome, Edge, Firefox and Safari). It relies on modern platform features such as CSS `:has()`, `<dialog>`, CSS 3D transforms and `ResizeObserver`. With reduced motion enabled, the floating preview and transitions are disabled.

## Verification notes

- Manual and scripted browser checks cover frame switching, payload/subsystem combinations, empty and over-budget states, localStorage restore, reset cancel/confirm, JSON download, clipboard copy, print-to-PDF, drag/keyboard rotation, modal closing and responsive overflow from 320 px to 1440 px.
- An axe-core audit (WCAG 2 A/AA + 2.1 AA + 2.2 AA and best-practice rules) reports zero violations on desktop and mobile, including off-system and empty-build states, the mission brief dialog and the reset dialog.

## Credits

- Fonts: [Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif), [Manrope](https://fonts.google.com/specimen/Manrope) and [DM Mono](https://fonts.google.com/specimen/DM+Mono), distributed under the SIL Open Font License 1.1. Licence texts are in `assets/fonts/licenses/`.
- Form-factor reference: [CubeSat Design Specification, Rev. 14.1](https://static1.squarespace.com/static/5418c831e4b0fa4ecac1bacd/t/62193b7fc9e72e0053f00910/1645820809779/CDS+REV14_1+2022-02-09.pdf), Cal Poly, 2022.

VoxelSat is an independent concept tool and is not affiliated with Cal Poly or the CubeSat Program.
