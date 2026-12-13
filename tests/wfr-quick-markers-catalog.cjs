/* Run: node tests/wfr-quick-markers-catalog.cjs */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const catalogPath = path.resolve(__dirname, '..', 'wfr-quick-markers-catalog.js');
const catalog = require(catalogPath);

assert.equal(catalog.MODULE_VERSION, '2026.12.13.3', 'MODULE_VERSION must match expected release version');
assert.equal(catalog.DEFAULT_BUTTON_COUNT, 6, 'DEFAULT_BUTTON_COUNT must be 6');
assert.equal(catalog.MAX_BUTTON_COUNT, 12, 'MAX_BUTTON_COUNT must be 12');

// 1. UMD browser global check (window/globalThis)
{
  const sandbox = { self: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(catalogPath, 'utf8'), sandbox);
  assert.ok(sandbox.self.WFRQuickMarkersCatalog, 'UMD should attach WFRQuickMarkersCatalog to self in browser mode');
  assert.equal(sandbox.self.WFRQuickMarkersCatalog.MODULE_VERSION, '2026.12.13.3', 'Browser UMD export should expose MODULE_VERSION');
  assert.equal(sandbox.self.WFRQuickMarkersCatalog.DEFAULT_BUTTON_COUNT, 6, 'Browser UMD export should expose DEFAULT_BUTTON_COUNT');
  assert.equal(sandbox.self.WFRQuickMarkersCatalog.MAX_BUTTON_COUNT, 12, 'Browser UMD export should expose MAX_BUTTON_COUNT');
  assert.equal(
    sandbox.self.WFRQuickMarkersCatalog.CATALOG.length,
    catalog.CATALOG.length,
    'Browser UMD export should match CommonJS export'
  );
}

// 2. Catalog size & structural completeness
assert.ok(Array.isArray(catalog.CATALOG), 'CATALOG must be an array');
assert.ok(catalog.CATALOG.length >= 38, `CATALOG must contain at least 38 entries, got ${catalog.CATALOG.length}`);
assert.equal(Object.keys(catalog.CATALOG_BY_ID).length, catalog.CATALOG.length, 'CATALOG_BY_ID keys must match CATALOG length');

for (const entry of catalog.CATALOG) {
  assert.ok(entry.id && typeof entry.id === 'string', `Entry missing id: ${JSON.stringify(entry)}`);
  assert.ok(entry.label && typeof entry.label === 'string', `Entry missing label: ${entry.id}`);
  assert.ok(
    entry.scientificName === null || (typeof entry.scientificName === 'string' && entry.scientificName.length > 0),
    `Invalid scientificName on ${entry.id}`
  );
  assert.ok(entry.taxonRank && typeof entry.taxonRank === 'string', `Missing taxonRank on ${entry.id}`);
  assert.ok(entry.category && typeof entry.category === 'string', `Missing category on ${entry.id}`);
  assert.ok(entry.icon && typeof entry.icon === 'string', `Missing icon on ${entry.id}`);
  assert.ok(Array.isArray(entry.aliases) && entry.aliases.length > 0, `Missing aliases on ${entry.id}`);
  assert.equal(catalog.CATALOG_BY_ID[entry.id], entry, `CATALOG_BY_ID mismatch for ${entry.id}`);
}

// 3. All 13 required prompt entries & scientific-name honesty
const requiredExact = [
  { id: 'bald_eagle', label: 'Bald Eagle', scientificName: 'Haliaeetus leucocephalus', taxonRank: 'species', category: 'bird', icon: 'bald_eagle' },
  { id: 'eagle', label: 'Eagle', scientificName: null, taxonRank: 'group', category: 'bird', icon: 'eagle' },
  { id: 'vulture', label: 'Vulture', scientificName: null, taxonRank: 'family', category: 'bird', icon: 'vulture' },
  { id: 'turtle', label: 'Turtle', scientificName: null, taxonRank: 'order', category: 'reptile', icon: 'turtle' },
  { id: 'snake', label: 'Snake', scientificName: null, taxonRank: 'suborder', category: 'reptile', icon: 'snake' },
  { id: 'great_blue_heron', label: 'Great Blue Heron', scientificName: 'Ardea herodias', taxonRank: 'species', category: 'bird', icon: 'heron' },
  { id: 'great_egret', label: 'Great Egret', scientificName: 'Ardea alba', taxonRank: 'species', category: 'bird', icon: 'egret' },
  { id: 'goose', label: 'Goose', scientificName: null, taxonRank: 'group', category: 'bird', icon: 'goose' },
  { id: 'duck', label: 'Duck', scientificName: null, taxonRank: 'group', category: 'bird', icon: 'duck' },
  { id: 'cormorant', label: 'Cormorant', scientificName: null, taxonRank: 'family', category: 'bird', icon: 'cormorant' },
  { id: 'kingfisher', label: 'Kingfisher', scientificName: null, taxonRank: 'family', category: 'bird', icon: 'kingfisher' },
  { id: 'muskrat', label: 'Muskrat', scientificName: 'Ondatra zibethicus', taxonRank: 'species', category: 'mammal', icon: 'muskrat' },
  { id: 'deer', label: 'Deer', scientificName: null, taxonRank: 'family', category: 'mammal', icon: 'deer' }
];

for (const req of requiredExact) {
  const actual = catalog.CATALOG_BY_ID[req.id];
  assert.ok(actual, `Missing required catalog entry: ${req.id}`);
  assert.equal(actual.label, req.label, `${req.id} label`);
  assert.equal(actual.scientificName, req.scientificName, `${req.id} scientificName`);
  assert.equal(actual.taxonRank, req.taxonRank, `${req.id} taxonRank`);
  assert.equal(actual.category, req.category, `${req.id} category`);
  assert.equal(actual.icon, req.icon, `${req.id} icon`);
}

// Broad taxa must never have fabricated scientific names
for (const broadId of ['eagle', 'vulture', 'turtle', 'snake', 'goose', 'duck', 'cormorant', 'kingfisher', 'deer', 'hawk', 'owl', 'pelican', 'shorebird', 'frog', 'fox', 'squirrel', 'rabbit']) {
  const entry = catalog.CATALOG_BY_ID[broadId];
  assert.ok(entry, `Missing broad catalog entry: ${broadId}`);
  assert.equal(entry.scientificName, null, `Broad entry ${broadId} must have scientificName === null`);
}

// 4. Broad vs specific species separation (never merged)
const separationPairs = [
  ['Eagle', 'eagle', 'Bald Eagle', 'bald_eagle'],
  ['Vulture', 'vulture', 'Turkey Vulture', 'turkey_vulture'],
  ['Turtle', 'turtle', 'Snapping Turtle', 'snapping_turtle'],
  ['Goose', 'goose', 'Canada Goose', 'canada_goose'],
  ['Deer', 'deer', 'White-tailed Deer', 'white_tailed_deer'],
  ['Kingfisher', 'kingfisher', 'Belted Kingfisher', 'belted_kingfisher']
];

for (const [broadName, broadId, specName, specId] of separationPairs) {
  const broadRes = catalog.normalizeWildlifeIdentity(broadName);
  const specRes = catalog.normalizeWildlifeIdentity(specName);
  assert.ok(broadRes && specRes, `Failed to resolve pair ${broadName} / ${specName}`);
  assert.equal(broadRes.id, broadId);
  assert.equal(specRes.id, specId);
  assert.notEqual(broadRes.canonicalKey, specRes.canonicalKey, `${broadName} must never merge with ${specName}`);
}

// Even if observation has broad common name + species scientific name, broad common name is preserved
{
  const res = catalog.normalizeWildlifeIdentity({
    subjectCommonName: 'Eagle',
    subjectScientificName: 'Haliaeetus leucocephalus',
    category: 'bird'
  });
  assert.equal(res.id, 'eagle');
  assert.equal(res.scientificName, null);
}

// 5. Alias and scientific-name normalization
assert.equal(catalog.normalizeWildlifeIdentity('geese').id, 'goose');
assert.equal(catalog.normalizeWildlifeIdentity('turtles').id, 'turtle');
assert.equal(catalog.normalizeWildlifeIdentity('Haliaeetus leucocephalus').id, 'bald_eagle');
assert.equal(catalog.normalizeWildlifeIdentity('  red-tailed   hawk ').id, 'red_tailed_hawk');
assert.equal(catalog.normalizeWildlifeIdentity('GBH').id, 'great_blue_heron');
assert.equal(
  catalog.normalizeWildlifeIdentity({
    subjectCommonName: '',
    subjectScientificName: 'Haliaeetus leucocephalus',
    category: 'bird'
  }).id,
  'bald_eagle'
);

// Non-aligned common name must NOT be overridden by scientific name
{
  const golden = catalog.normalizeWildlifeIdentity({
    subjectCommonName: 'Golden Eagle',
    subjectScientificName: 'Aquila chrysaetos',
    category: 'bird'
  });
  assert.equal(golden.id, 'custom:golden_eagle');
  assert.equal(golden.isCustom, true);
  assert.equal(golden.label, 'Golden Eagle');
  assert.equal(golden.scientificName, 'Aquila chrysaetos');
}

// quickMarkerId handling and user-edited subjectCommonName override
{
  const directQuick = catalog.normalizeWildlifeIdentity({
    quickMarkerId: 'bald_eagle',
    subjectCommonName: '',
    category: 'bird'
  });
  assert.equal(directQuick.id, 'bald_eagle');

  const overriddenQuick = catalog.normalizeWildlifeIdentity({
    quickMarkerId: 'bald_eagle',
    subjectCommonName: 'Red-tailed Hawk',
    category: 'bird'
  });
  assert.equal(overriddenQuick.id, 'red_tailed_hawk');
}

// 6. Generic & non-wildlife exclusions
for (const generic of ['', '   ', 'unknown', 'Unknown', 'unidentified', 'Field mark', 'sighting', 'observation', 'mark', 'none', 'n/a', 'N/A', 'other', 'na', '?']) {
  assert.equal(catalog.normalizeWildlifeIdentity(generic), null, `Generic string "${generic}" must return null`);
}

assert.equal(
  catalog.normalizeWildlifeIdentity({ subjectCommonName: 'Thunderstorm', category: 'weather' }),
  null,
  'weather category must return null'
);
assert.equal(
  catalog.normalizeWildlifeIdentity({ subjectCommonName: 'Cattail Marsh', category: 'habitat' }),
  null,
  'habitat category must return null'
);

// 7. Custom species handling
{
  const customWithSci = catalog.normalizeWildlifeIdentity({
    subjectCommonName: 'Painted Turtle',
    subjectScientificName: 'Chrysemys picta',
    category: 'reptile'
  });
  assert.deepEqual(customWithSci, {
    canonicalKey: 'custom:painted_turtle',
    id: 'custom:painted_turtle',
    label: 'Painted Turtle',
    scientificName: 'Chrysemys picta',
    taxonRank: 'species',
    category: 'reptile',
    icon: 'generic_reptile',
    isCustom: true
  });

  const customNoSci = catalog.normalizeWildlifeIdentity({
    subjectCommonName: 'Mystery Frog',
    subjectScientificName: null,
    category: 'amphibian'
  });
  assert.equal(customNoSci.id, 'custom:mystery_frog');
  assert.equal(customNoSci.label, 'Mystery Frog');
  assert.equal(customNoSci.scientificName, null);
  assert.equal(customNoSci.taxonRank, 'unknown');
  assert.equal(customNoSci.icon, 'generic_amphibian');
  assert.equal(customNoSci.isCustom, true);

  const customMarkersMap = {
    'custom:painted_turtle': {
      id: 'custom:painted_turtle',
      label: 'Painted Turtle',
      scientificName: 'Chrysemys picta',
      taxonRank: 'species',
      category: 'reptile',
      icon: 'turtle',
      aliases: ['painted turtle', 'midland painted turtle']
    }
  };
  const resolvedFromMap = catalog.normalizeWildlifeIdentity('Midland Painted Turtle', customMarkersMap);
  assert.equal(resolvedFromMap.id, 'custom:painted_turtle');
  assert.equal(resolvedFromMap.icon, 'turtle');
  assert.equal(resolvedFromMap.isCustom, true);

  assert.equal(catalog.getMarkerById('custom:painted_turtle', customMarkersMap).label, 'Painted Turtle');
  assert.ok(catalog.searchCatalog('painted', customMarkersMap).some((m) => m.id === 'custom:painted_turtle'));
}

// 8. SVG rendering & safety checks for every catalog entry and icon
for (const entry of catalog.CATALOG) {
  const svg = catalog.getMarkerSvg(entry.icon, entry.category);
  assert.ok(typeof svg === 'string' && svg.startsWith('<svg ') && svg.endsWith('</svg>'), `Invalid SVG for ${entry.id}`);
  assert.ok(svg.includes('viewBox="0 0 48 48"'), `Missing viewBox on ${entry.id}`);
  assert.ok(!/<script/i.test(svg), `Forbidden <script> in SVG for ${entry.id}`);
  assert.ok(!/\bon\w+\s*=/i.test(svg), `Forbidden inline event handler in SVG for ${entry.id}`);
  assert.ok(!/https?:\/\//i.test(svg) && !/javascript:/i.test(svg), `Forbidden external/script URL in SVG for ${entry.id}`);
}

for (const [iconName, svg] of Object.entries(catalog.ICONS)) {
  assert.ok(typeof svg === 'string' && svg.startsWith('<svg ') && svg.endsWith('</svg>'), `Invalid SVG in ICONS.${iconName}`);
  assert.ok(!/<script/i.test(svg), `Forbidden <script> in ICONS.${iconName}`);
  assert.ok(!/\bon\w+\s*=/i.test(svg), `Forbidden inline event handler in ICONS.${iconName}`);
  assert.ok(!/https?:\/\//i.test(svg) && !/javascript:/i.test(svg), `Forbidden external/script URL in ICONS.${iconName}`);
}

assert.notEqual(catalog.ICONS.bald_eagle, catalog.ICONS.eagle, 'bald_eagle and eagle icons must be visually distinct');
assert.equal(catalog.getMarkerSvg('missing_icon', 'bird'), catalog.ICONS.generic_bird);
assert.equal(catalog.getMarkerSvg('missing_icon', 'reptile'), catalog.ICONS.generic_reptile);
assert.equal(catalog.getMarkerSvg('missing_icon', 'mammal'), catalog.ICONS.generic_mammal);
assert.equal(catalog.getMarkerSvg('missing_icon', 'amphibian'), catalog.ICONS.generic_amphibian);
assert.equal(catalog.getMarkerSvg('missing_icon', 'other'), catalog.ICONS.generic_wildlife);

// 9. Default areas, seasonal profiles, and general fallbacks integrity
assert.equal(catalog.DEFAULT_AREAS.length, 6);
assert.equal(catalog.DEFAULT_SEASONAL_PROFILES.length, 11);
for (const profile of catalog.DEFAULT_SEASONAL_PROFILES) {
  assert.ok(/^\d{2}-\d{2}$/.test(profile.startMonthDay), `Invalid startMonthDay on ${profile.id}`);
  assert.ok(/^\d{2}-\d{2}$/.test(profile.endMonthDay), `Invalid endMonthDay on ${profile.id}`);
  assert.ok(profile.markers.length > 0, `Empty markers on ${profile.id}`);
  for (const mId of profile.markers) {
    assert.ok(catalog.CATALOG_BY_ID[mId], `Unknown marker "${mId}" in profile ${profile.id}`);
  }
}
for (const mId of catalog.GENERAL_FALLBACK_MARKERS) {
  assert.ok(catalog.CATALOG_BY_ID[mId], `Unknown marker "${mId}" in GENERAL_FALLBACK_MARKERS`);
}

// 10. createDefaultConfig() and normalizeConfig() validation & clamping
{
  const def = catalog.createDefaultConfig();
  assert.equal(def.id, 'default');
  assert.equal(def.schemaVersion, 1);
  assert.equal(def.enabled, true);
  assert.equal(def.hapticsEnabled, true);
  assert.equal(def.mode, 'adaptive');
  assert.equal(def.buttonCount, 6);
  assert.equal(def.selectedAreaId, 'auto');
  assert.equal(def.lookbackDays, 30);
  assert.equal(def.encounterWindowMinutes, 10);
  assert.equal(def.encounterDistanceMiles, 0.25);
  assert.deepEqual(def.manualIds, ['bald_eagle', 'vulture', 'turtle', 'great_blue_heron', 'snake', 'deer']);
  assert.equal(def.areas.length, 6);
  assert.equal(def.seasonalProfiles.length, 11);

  // Clamping and validation
  const normLow = catalog.normalizeConfig({
    mode: 'invalid_mode',
    buttonCount: 0,
    lookbackDays: 45,
    encounterWindowMinutes: -5,
    encounterDistanceMiles: 0,
    pinnedIds: ['bald_eagle', 'bald_eagle', '', null, 'turtle']
  });
  assert.equal(normLow.mode, 'adaptive');
  assert.equal(normLow.buttonCount, 1);
  assert.equal(normLow.lookbackDays, 30);
  assert.equal(normLow.encounterWindowMinutes, 10);
  assert.equal(normLow.encounterDistanceMiles, 0.25);
  assert.deepEqual(normLow.pinnedIds, ['bald_eagle', 'turtle']);

  const normHigh = catalog.normalizeConfig({
    mode: 'seasonal',
    buttonCount: 99,
    lookbackDays: 90,
    encounterWindowMinutes: 999,
    encounterDistanceMiles: 200
  });
  assert.equal(normHigh.mode, 'seasonal');
  assert.equal(normHigh.buttonCount, 12);
  assert.equal(normHigh.lookbackDays, 90);
  assert.equal(normHigh.encounterWindowMinutes, 240);
  assert.equal(normHigh.encounterDistanceMiles, 50);

  const normNine = catalog.normalizeConfig({ buttonCount: 9 });
  assert.equal(normNine.buttonCount, 9);

  // Mutations on returned config do not mutate defaults
  def.areas[0].name = 'Modified';
  def.manualIds.push('duck');
  const def2 = catalog.createDefaultConfig();
  assert.equal(def2.areas[0].name, 'Gibson Lake');
  assert.equal(def2.manualIds.length, 6);
}

// 11. Cross-file version compatibility sync check
{
  const repoRoot = path.resolve(__dirname, '..');
  const expectedVer = catalog.MODULE_VERSION;
  const engine = require('../wfr-quick-markers-engine.js');
  const htmlText = fs.readFileSync(path.join(repoRoot, 'wildlife-field-recorder.html'), 'utf8');
  const swText = fs.readFileSync(path.join(repoRoot, 'wfr-sw.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'junk-drawer.json'), 'utf8'));

  assert.equal(engine.MODULE_VERSION, expectedVer, 'engine MODULE_VERSION mismatch');
  assert.match(htmlText, new RegExp(`const APP_VERSION = '${expectedVer.replace(/\./g, '\\.')}';`), 'HTML APP_VERSION mismatch');
  assert.match(htmlText, new RegExp(`data-deploy-version="${expectedVer.replace(/\./g, '\\.')}"`), 'HTML deploy footer version mismatch');
  assert.match(htmlText, new RegExp(`wfr-quick-markers-catalog\\.js\\?v=${expectedVer.replace(/\./g, '\\.')}`), 'HTML catalog script cache-bust version mismatch');
  assert.match(htmlText, new RegExp(`wfr-quick-markers-engine\\.js\\?v=${expectedVer.replace(/\./g, '\\.')}`), 'HTML engine script cache-bust version mismatch');
  assert.match(swText, new RegExp(`WFR_CACHE_VERSION\\s*=\\s*'${expectedVer.replace(/\./g, '\\.')}'`), 'wfr-sw.js cache version mismatch');
  assert.equal(manifest.pages['wildlife-field-recorder.html'].version, expectedVer, 'junk-drawer.json version mismatch');
}

console.log(`PASS: WFRQuickMarkersCatalog tests passed (${catalog.CATALOG.length} catalog entries, ${Object.keys(catalog.ICONS).length} SVG icons, normalization, config, and version sync checks).`);
