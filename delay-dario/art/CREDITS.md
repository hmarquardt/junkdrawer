# Delay Dario — artwork credits and provenance

Art pipeline for the satirical award identity. Nothing here changes game logic;
these are assets for visual approval before any integration.

## Review set (`art/review/`)

| File | Size | What it is |
|---|---|---|
| `1-portrait-hero.png` | 1024×1536 | Key-art portrait used for the satirical award branding |
| `2-award-branding.png` | 3200×4000 | Award plate: portrait + "MAN OF THE YEAR" lockup + crown-sigil seal |
| `3-gameplay-mockup.png` | 5120×2880 | Gameplay mockup: portrait on the policy board, darts, obsidian bunker, HUD |

Each has a `-preview.jpg` at 1500px for quick viewing.

## Licensed photographic references

Facial likeness is anchored to real photographs, not invented. All three are
**CC BY 2.0** via Wikimedia Commons:

| File | Source | Author | Licence |
|---|---|---|---|
| `reference/ref-closeup.jpg` | [Dario Amodei at TechCrunch Disrupt 2023 02 (close up cropped)](https://commons.wikimedia.org/wiki/File:Dario_Amodei_at_TechCrunch_Disrupt_2023_02_(close_up_cropped).jpg) | TechCrunch | CC BY 2.0 |
| `reference/ref-2023-01.jpg` | [Dario Amodei at TechCrunch Disrupt 2023 01 (cropped)](https://commons.wikimedia.org/wiki/File:Dario_Amodei_at_TechCrunch_Disrupt_2023_01_(cropped).jpg) | TechCrunch | CC BY 2.0 |
| `reference/ref-ukgov.jpg` | [Dario Amodei in 2023 (cropped)](https://commons.wikimedia.org/wiki/File:Dario_Amodei_in_2023_(cropped).jpg) | UK Prime Minister | CC BY 2.0 |

CC BY 2.0 requires attribution. If any derived portrait ships publicly, the page
must carry credit — for example a line in the footer or an "Art credits" note:
*"Portrait derived from photography by TechCrunch (CC BY 2.0)."*

## Calypso (Operation Calypso addendum)

Calypso is the horse TIME reported on December 10, 2026 that Dario Amodei talks
big decisions through with. In the game she is a control-room video feed beside
the target, labelled **CALYPSO — CHIEF EQUINE ADVISOR**. She is satirical
scenery: she never covers the scoring disc, never takes a dart and never affects
the scorecard.

### The photograph

One image, generated once — there was no artwork approval cycle. Prompt and
pipeline live in `tools/make-calypso-portrait.cjs`:

- `art/out/calypso-portrait.png` — 1536x1024 generation (staging, not committed)
- `delay-dario/calypso-portrait.jpg` — 768x512 plate that ships
- `delay-dario/calypso-portrait.js` — the same plate as a data URI, because a
  `file://` page taints a canvas that draws a local image and WebGL refuses the
  texture (same constraint as `portrait-board.js`)

### The voice

Six **CC0 1.0** recordings of real horses, sourced through the Openverse API
from Freesound, trimmed to the strongest window, faded, peak-normalised to
-3 dBFS and encoded as small mono MP3s by `tools/make-calypso-audio.py`. The
full machine-readable manifest, including creator and landing page for every
file, is `delay-dario/audio/CREDITS.json`. CC0 asks for no attribution; it is
recorded anyway so provenance stays auditable.

| Cue | Source | Creator | Licence |
|---|---|---|---|
| `calypso-whinny.mp3` | [Horse_Whinny.wav](https://freesound.org/people/foxen10/sounds/149024) | foxen10 | CC0 1.0 |
| `calypso-snort.mp3` | [Horse(snort)_2.wav](https://freesound.org/people/o_ciz/sounds/475479) | o_ciz | CC0 1.0 |
| `calypso-neigh.mp3` | [Excited horse whinny](https://freesound.org/people/craigsmith/sounds/675419) | craigsmith | CC0 1.0 |
| `calypso-round.mp3` | [Horse_neighing.wav](https://freesound.org/people/Lydmakeren/sounds/510903) | Lydmakeren | CC0 1.0 |
| `calypso-final-up.mp3` | [Excited horse whinny](https://freesound.org/people/craigsmith/sounds/675419) | craigsmith | CC0 1.0 |
| `calypso-final-down.mp3` | [Four Horse Snorts](https://freesound.org/people/craigsmith/sounds/437111) | craigsmith | CC0 1.0 |

No font, model or third-party asset was added for her.

## How the assets are made

- `tools/make-portrait-art.cjs` — calls an image-generation model with the
  licensed photograph as the seed so the likeness is reproduced rather than
  invented. Writes `art/out/portrait-hero.png`, `board-face.png`,
  `env-bunker.png`. Requires `OPENAI_API_KEY`; set `DD_IMAGE_MODEL` to override
  the model.
- `tools/prep-board-face.py` — crops the portrait out of the generated board,
  applies a radial falloff so the face emerges from black, and emits
  `delay-dario/portrait-board.js`: the same plate as a data URI. The data URI is
  deliberate — a `file://` image drawn into a canvas taints it, and WebGL
  refuses to upload a tainted canvas, so the board would break when the page is
  opened locally. The texture is 1200px (the board is ~900 CSS px).
- `tools/make-mockup.cjs` — renders a scene HTML file to PNG at 2× DPR.
- `tools/check-mockup-layout.cjs` — fails if HUD, legend, lockup, board or
  ticker overlap in the mockup scene.

Scenario: `node delay-dario/tools/make-portrait-art.cjs` → `python3 delay-dario/tools/prep-board-face.py`
→ `node delay-dario/tools/make-mockup.cjs gameplay-final` → `node delay-dario/tools/make-mockup.cjs award-card award-scene.html 1600x2000`.

## Fidelity notes

- The mockup's scoring geometry is not decorative: ring radii come from `BAND`
  in `delay-dario/lounge.js` and the twelve wedges are the shipped policy set,
  so the mockup scores what the game scores.
- The generated `board-face.png` still carries a traditional sisal dartboard
  around the portrait (the model would not drop it despite explicit negatives).
  That board is *not* used — only the inner portrait is cropped out. The rings
  drawn in the mockup are the cold cyan/crimson vectors.
- Likeness is deliberately non-graphic: composed, neutral, no injury or gore.
