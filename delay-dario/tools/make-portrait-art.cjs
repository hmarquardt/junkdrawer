/*
 * delay-dario/tools/make-portrait-art.cjs
 *
 * Generates the photographic-grade portrait artwork for the game's satirical
 * award identity, using an actual image-generation model seeded with a
 * properly licensed reference photograph.
 *
 *   node delay-dario/tools/make-portrait-art.cjs            # all assets
 *   node delay-dario/tools/make-portrait-art.cjs portrait-hero
 *
 * References live in delay-dario/art/reference/ and are CC BY 2.0
 * (TechCrunch, UK Prime Minister) via Wikimedia Commons. See
 * delay-dario/art/CREDITS.md. They are inputs only; the generated outputs are
 * original compositions built on top of them.
 *
 * Outputs go to delay-dario/art/out/.
 *
 * Requires OPENAI_API_KEY. Set DD_IMAGE_MODEL to override the default model.
 * Generation is slow (tens of seconds per image), so this tool prints one
 * progress line per asset and is safe to re-run.
 */
const fs = require('node:fs');
const path = require('node:path');

const OUT_DIR = path.resolve(__dirname, '..', 'art', 'out');
const REF_DIR = path.resolve(__dirname, '..', 'art', 'reference');
const MODEL = process.env.DD_IMAGE_MODEL || 'gpt-image-2';

const LIKENESS =
  'CRITICAL: the man in this photograph is Dario Amodei. Reproduce his exact ' +
  'identifiable facial likeness: the same face shape, jawline, nose, brow, ' +
  'closely cropped curly dark hair, the black rounded-rectangle eyeglasses, ' +
  'and the same eye shape and spacing. Do not beautify, do not slim the face, ' +
  'do not restyle the glasses, do not substitute a generic or composite face. ' +
  'The result must be recognisable as this specific person without any name. ' +
  'Composed, neutral, non-graphic: no gore, no injury, no wound imagery. ' +
  'No text, no letters, no numerals, no watermarks anywhere in the image.';


const ASSETS = [
  {
    name: 'portrait-hero',
    reference: 'ref-closeup.jpg',
    size: '1024x1536',
    prompt:
      'Premium key-art portrait for a modern commercial video game, built from ' +
      'this photograph of a tech executive. ' +
      LIKENESS +
      ' Treatment: cinematic three-quarter bust, subject slightly off-centre, ' +
      'quietly confident expression, looking just past camera. Cold cyan key ' +
      'light from the upper left, hot crimson rim light along the right edge of ' +
      'the face and hair, near-black obsidian backdrop with a faint volumetric ' +
      'haze. Fine screen-printed halftone and subtle scanline texture over the ' +
      'shadows only; the face itself stays clean, photographic and highly ' +
      'detailed. Shallow depth of field, 85mm lens look, glossy ' +
      'current-generation game key art quality.'
  },
  {
    name: 'board-face',
    reference: 'ref-closeup.jpg',
    size: '1024x1024',
    prompt:
      'Front-facing symmetrical head-and-shoulders portrait of the man in this ' +
      'photograph, tightly framed and filling the square frame edge to edge. ' +
      LIKENESS +
      ' Camera dead-on and centred, crown of the head near the top edge, chin ' +
      'and shoulders low in frame, neutral composed expression, mouth closed, ' +
      'eyes to camera. Lighting uniform and frontal so the whole face is evenly ' +
      'readable, with only gentle shaping from the sides. Smooth gunmetal-grey ' +
      'studio backdrop, softly lit, no props and no environment. Cinematic ' +
      'colour grade, cool shadows, faint warm sheen on the skin. Photographic ' +
      'realism throughout, no drawn outlines, no posterising, no illustration. ' +
      'Do NOT add a dartboard, dartboard rings, board segments, sisal texture, ' +
      'metal wire spider, numbers or any target furniture: the frame contains ' +
      'only the person on a plain backdrop.'
  },
  {
    name: 'env-bunker',
    reference: 'ref-closeup.jpg',
    size: '1536x1024',
    prompt:
      'Wide establishing shot of a dark, contemporary, cinematic command ' +
      'bunker: black glass and smoked-steel control room, one tall monolithic ' +
      'slab on the left, a curved wall of thin cyan telemetry readouts and ' +
      'stacked server racks on the right, a single crimson warning rail glowing ' +
      'across the far wall, wet polished concrete floor with long red and cyan ' +
      'reflections, cold overhead coffer light with visible volumetric shafts, ' +
      'faint floor haze. Empty: no people, no portraits, no dartboard, no text, ' +
      'no logos. Premium AAA game environment art quality, wide-angle ' +
      'architectural photography look, rich blacks that still hold visible ' +
      'surface detail and material texture.'
  }
];


function pickAssets(argv) {
  const names = argv.filter((a) => !a.startsWith('--'));
  if (!names.length) return ASSETS;
  const picked = ASSETS.filter((a) => names.includes(a.name));
  const missing = names.filter((n) => !picked.some((a) => a.name === n));
  if (missing.length) throw new Error('unknown asset(s): ' + missing.join(', '));
  return picked;
}

async function generate(asset) {
  const refPath = path.join(REF_DIR, asset.reference);
  if (!fs.existsSync(refPath)) {
    throw new Error('missing reference image: ' + refPath);
  }
  const form = new FormData();
  form.append('model', MODEL);
  form.append(
    'image[]',
    new Blob([fs.readFileSync(refPath)], { type: 'image/jpeg' }),
    asset.reference
  );
  form.append('prompt', asset.prompt);
  form.append('size', asset.size);
  form.append('quality', 'high');
  form.append('n', '1');

  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.OPENAI_API_KEY },
    body: form,
    signal: AbortSignal.timeout(600000)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      res.status + ' ' + JSON.stringify(body.error || body).slice(0, 400)
    );
  }
  const b64 = body.data && body.data[0] && body.data[0].b64_json;
  if (!b64) throw new Error('no image in response: ' + Object.keys(body));
  const outPath = path.join(OUT_DIR, asset.name + '.png');
  fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
  return outPath;
}

(async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error('OPENAI_API_KEY is not set');
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const targets = pickAssets(process.argv.slice(2));
  for (const asset of targets) {
    const started = Date.now();
    process.stdout.write('generating ' + asset.name + ' … ');
    try {
      const out = await generate(asset);
      const kb = Math.round(fs.statSync(out).size / 1024);
      console.log(
        'ok ' + path.basename(out) + ' (' + kb + ' KB, ' +
        Math.round((Date.now() - started) / 1000) + 's)'
      );
    } catch (err) {
      console.log('FAILED');
      console.error('  ' + asset.name + ': ' + err.message);
      process.exitCode = 1;
    }
  }
})();
