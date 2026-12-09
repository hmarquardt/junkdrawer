# Zero to Hero: An AI Journey — Visual Assets & Provenance

This directory holds the dedicated raster assets and analytics helper for [`../zero-to-hero-ai-journey.html`](../zero-to-hero-ai-journey.html).

## Single-File Architecture Exception

Junk Drawer defaults to single-file HTML pages. Because this beginner tutorial ships 16 annotated real-browser screenshots, 18 preserved unannotated originals, 5 full-resolution creative examples, and a required `1200×630` PNG social preview (`WPS-05` / `WPS-06`), storing raster media as external optimized WebP/PNG files in an artifact-specific directory keeps the HTML lightweight, enables native browser lazy loading (`loading="lazy"`), and provides the direct HTTPS raster URL required by Open Graph and X Cards. This follows the same artifact-directory pattern used by `ai-learning-playbook/` and `andi-the-rat-slayer/`.

## Capture Environment & Privacy Controls

- **Capture date:** December 9, 2026
- **Browser:** Google Chrome 158 (real headed browser via Playwright, clean isolated temporary profile)
- **Desktop viewport:** `1440×1000` (consistent across all desktop captures; `01-open-chatgpt.webp` adds a clean `66px` browser address-bar header showing `https://chatgpt.com`)
- **Mobile-width viewport:** `390×844` (mobile web browser layout — explicitly labeled as mobile web browser, not the native ChatGPT iOS/Android app)
- **Authenticated account tier:** ChatGPT Plus (all tutorial prompts also work on the Free tier, subject to Free-plan daily message and image limits)
- **Privacy & redaction:**
  - Unauthenticated captures (`01`, `01b`, `02`, `02b`, `03`) contain zero personal data.
  - Authenticated captures were taken with the ChatGPT left sidebar collapsed so zero existing private conversations or account names appear.
  - The small bottom-left account initials circle (`x=0..49, y=940..1000` on `1440×1000` captures) was deterministically replaced with matching sidebar background (`#FCFCFC`) in both `originals/` and `annotated/`.

## Creative Examples Log (Phase 3)

All five creative images in `creative/` were generated live in ChatGPT on **December 9, 2026** (ChatGPT Plus) using the exact tutorial prompts verbatim without prompt-engineering tweaks:

1. **`creative/01-cottage-sunset.webp`** (original `1448×1086` PNG → `1280×960` WebP)
   - Prompt (`p6`, verbatim): *"Create a beautiful watercolor painting of a cozy little cottage beside a lake at sunset. Add a red canoe, wildflowers, and warm light in the windows. Make it landscape-shaped, with no words or lettering."*
2. **`creative/02-cottage-winter.webp`** (original `1448×1086` PNG → `1280×960` WebP)
   - Follow-up prompt (`p7`, verbatim, same conversation): *"Keep the same cottage and lake, but turn the scene into a snowy winter morning with a light dusting of snow and a pale pink sunrise."*
3. **`creative/03-movie-poster.webp`** (original `1024×1536` PNG → `1024×1536` WebP)
   - Setup prompt (`p8`, verbatim) + fictional answers:
     - Hobbies: *"I love backyard birdwatching, baking sourdough bread, and fixing up old bicycles in my garage."*
     - Personality: *"Curious, a little stubborn, always over-prepared with snacks, and quick to laugh at myself."*
     - Favorite movies: *"Lighthearted treasure-hunt and road-trip adventure comedies with lots of heart."*
   - Result: ***The Great Crumb Chase*** — *"He's got bread, a bike, and absolutely no business saving the day."*
   - Poster prompt (`p9`, verbatim): *"Now create a colorful portrait-shaped movie poster for the fictional movie you just invented. Use the movie title and tagline exactly as written. Make it look like a real adventure movie poster, but keep it fun and original. Make the main character fictional; don't use any real person's face."*
4. **`creative/04-movie-poster-dramatic.webp`** (original `1024×1536` PNG → `1024×1536` WebP)
   - Revision prompt (`p10`, verbatim, same conversation): *"Keep the title and tagline exactly the same. Make the poster more dramatic, with a golden sunset, and make the title larger and easier to read."*
5. **`creative/05-raccoon-bookstore.webp`** (original `1254×1254` PNG → `1100×1100` WebP)
   - Bonus prompt (`p12`, verbatim): *"Create a whimsical illustration of a raccoon wearing reading glasses and running a tiny bookstore in a tree. Square format, warm lighting, no lettering."*

## Social Preview

- **`og-card.png`**: Deterministically generated `1200×630` PNG (`optimize=True`) featuring the title **ZERO TO HERO**, subtitle **An AI Journey**, supporting line **From your first question to your first creation**, Hank's Junk Drawer attribution, and a visual progression from a first prompt to three real generated creations.
