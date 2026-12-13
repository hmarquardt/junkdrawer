/* Run: node tests/wfr-quick-markers-engine.cjs */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Engine = require('../wfr-quick-markers-engine.js');

// Deterministic test catalog with strict scientificName: null for broad wildlife taxa.
const TEST_MARKERS = [
  { id: 'bald_eagle', canonicalKey: 'species:bald_eagle', commonName: 'Bald Eagle', shortLabel: 'Bald Eagle', scientificName: 'Haliaeetus leucocephalus', category: 'bird', icon: '🦅', specificity: 'species' },
  { id: 'broad_eagle', canonicalKey: 'broad:eagle', commonName: 'Eagle', shortLabel: 'Eagle', scientificName: null, category: 'bird', icon: '🦅', specificity: 'broad' },
  { id: 'snow_goose', canonicalKey: 'species:snow_goose', commonName: 'Snow Goose', shortLabel: 'Snow Goose', scientificName: 'Anser caerulescens', category: 'bird', icon: '🪿', specificity: 'species' },
  { id: 'canada_goose', canonicalKey: 'species:canada_goose', commonName: 'Canada Goose', shortLabel: 'Canada Goose', scientificName: 'Branta canadensis', category: 'bird', icon: '🪿', specificity: 'species' },
  { id: 'broad_goose', canonicalKey: 'broad:goose', commonName: 'Goose', shortLabel: 'Goose', scientificName: null, category: 'bird', icon: '🪿', specificity: 'broad' },
  { id: 'sandhill_crane', canonicalKey: 'species:sandhill_crane', commonName: 'Sandhill Crane', shortLabel: 'Sandhill Crane', scientificName: 'Antigone canadensis', category: 'bird', icon: '🦩', specificity: 'species' },
  { id: 'mallard', canonicalKey: 'species:mallard', commonName: 'Mallard', shortLabel: 'Mallard', scientificName: 'Anas platyrhynchos', category: 'bird', icon: '🦆', specificity: 'species' },
  { id: 'great_blue_heron', canonicalKey: 'species:great_blue_heron', commonName: 'Great Blue Heron', shortLabel: 'GB Heron', scientificName: 'Ardea herodias', category: 'bird', icon: '🪶', specificity: 'species' },
  { id: 'belted_kingfisher', canonicalKey: 'species:belted_kingfisher', commonName: 'Belted Kingfisher', shortLabel: 'Kingfisher', scientificName: 'Megaceryle alcyon', category: 'bird', icon: '🐦', specificity: 'species' },
  { id: 'white_tailed_deer', canonicalKey: 'species:white_tailed_deer', commonName: 'White-tailed Deer', shortLabel: 'WT Deer', scientificName: 'Odocoileus virginianus', category: 'mammal', icon: '🦌', specificity: 'species' },
  { id: 'broad_deer', canonicalKey: 'broad:deer', commonName: 'Deer', shortLabel: 'Deer', scientificName: null, category: 'mammal', icon: '🦌', specificity: 'broad' },
  { id: 'broad_turtle', canonicalKey: 'broad:turtle', commonName: 'Turtle', shortLabel: 'Turtle', scientificName: null, category: 'reptile', icon: '🐢', specificity: 'broad' },
  { id: 'eastern_box_turtle', canonicalKey: 'species:eastern_box_turtle', commonName: 'Eastern Box Turtle', shortLabel: 'Box Turtle', scientificName: 'Terrapene carolina', category: 'reptile', icon: '🐢', specificity: 'species' },
  { id: 'red_tailed_hawk', canonicalKey: 'species:red_tailed_hawk', commonName: 'Red-tailed Hawk', shortLabel: 'RT Hawk', scientificName: 'Buteo jamaicensis', category: 'bird', icon: '🦅', specificity: 'species' },
  { id: 'river_otter', canonicalKey: 'species:river_otter', commonName: 'North American River Otter', shortLabel: 'River Otter', scientificName: 'Lontra canadensis', category: 'mammal', icon: '🦦', specificity: 'species' }
];

const MARKERS_BY_ID = new Map();
const MARKERS_BY_NAME = new Map();
for (const m of TEST_MARKERS) {
  MARKERS_BY_ID.set(m.id, m);
  MARKERS_BY_ID.set(m.canonicalKey, m);
  MARKERS_BY_NAME.set(m.commonName.toLowerCase(), m);
}

const TEST_AREAS = [
  { id: 'gibson_lake', name: 'Gibson Lake', lat: 38.374, lon: -87.768, radiusMiles: 4.5, keywords: ['gibson', 'lake'] },
  { id: 'cane_ridge', name: 'Cane Ridge', lat: 38.338, lon: -87.798, radiusMiles: 2.5, keywords: ['cane ridge'] },
  { id: 'patoka_nwr', name: 'Patoka River NWR', lat: 38.366, lon: -87.350, radiusMiles: 6.0, keywords: ['patoka'] },
  { id: 'general', name: 'General', lat: null, lon: null, radiusMiles: null, keywords: [] }
];

const TEST_PROFILES = [
  {
    id: 'gibson_winter_waterfowl',
    name: 'Gibson Lake Winter Waterfowl & Eagles',
    areaId: 'gibson_lake',
    startMonthDay: '11-15',
    endMonthDay: '03-15',
    priority: 10,
    isFallback: false,
    markers: ['bald_eagle', 'snow_goose', 'canada_goose', 'mallard', 'sandhill_crane', 'broad_eagle']
  },
  {
    id: 'gibson_spring_migration',
    name: 'Gibson Lake Spring',
    areaId: 'gibson_lake',
    startMonthDay: '03-16',
    endMonthDay: '05-31',
    priority: 10,
    isFallback: false,
    markers: ['great_blue_heron', 'belted_kingfisher', 'mallard', 'eastern_box_turtle', 'red_tailed_hawk', 'white_tailed_deer']
  },
  {
    id: 'general_year_round',
    name: 'General Wildlife',
    areaId: 'general',
    startMonthDay: '01-01',
    endMonthDay: '12-31',
    priority: 1,
    isFallback: true,
    markers: ['white_tailed_deer', 'red_tailed_hawk', 'canada_goose', 'great_blue_heron', 'broad_turtle', 'broad_eagle']
  }
];

const NON_WILDLIFE_TERMS = new Set(['weather', 'habitat', 'unknown', 'unidentified', 'field mark', '']);

function testNormalizeWildlifeIdentity(obs, customMarkers) {
  if (!obs) return null;
  const rawCat = String(obs.category || '').trim().toLowerCase();
  if (rawCat === 'weather' || rawCat === 'habitat' || rawCat === 'note' || rawCat === 'noise') {
    return null;
  }

  const customList = Array.isArray(customMarkers) ? customMarkers : [];
  const qId = obs.quickMarkerId || obs.markerId;
  if (qId) {
    for (const cm of customList) {
      if (cm && (cm.id === qId || cm.canonicalKey === qId)) return Object.assign({}, cm);
    }
    if (MARKERS_BY_ID.has(qId)) return Object.assign({}, MARKERS_BY_ID.get(qId));
  }

  const common = String(obs.subjectCommonName || '').trim();
  const lower = common.toLowerCase();
  if (!common || NON_WILDLIFE_TERMS.has(lower)) {
    return null;
  }

  for (const cm of customList) {
    if (cm && String(cm.commonName || '').toLowerCase() === lower) {
      return Object.assign({}, cm);
    }
  }
  if (MARKERS_BY_NAME.has(lower)) {
    return Object.assign({}, MARKERS_BY_NAME.get(lower));
  }

  // Allow custom dynamic species if explicitly named
  const slug = lower.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return {
    id: slug,
    canonicalKey: 'species:' + slug,
    commonName: common,
    shortLabel: common,
    scientificName: obs.subjectScientificName || null,
    category: obs.category || 'wildlife',
    icon: '🐾',
    specificity: obs.subjectScientificName ? 'species' : 'broad'
  };
}

const TestCatalog = {
  MARKERS: TEST_MARKERS,
  GENERAL_FALLBACK_MARKERS: ['white_tailed_deer', 'red_tailed_hawk', 'canada_goose', 'great_blue_heron', 'broad_turtle', 'broad_eagle'],
  AREAS: TEST_AREAS,
  SEASONAL_PROFILES: TEST_PROFILES,
  normalizeWildlifeIdentity: testNormalizeWildlifeIdentity
};

function localTimestamp(year, month, day, hour = 12, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

const MS_DAY = 86400000;
const MS_MIN = 60000;
const MS_HOUR = 3600000;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

// ---------------------------------------------------------------------------
// 1. Constants & Calendar / Seasonal Profile Tests
// ---------------------------------------------------------------------------
test('MODULE_VERSION and GPS_VALIDITY_RULES match specification', () => {
  assert.equal(Engine.MODULE_VERSION, '2026.12.13.3');
  const inst = Engine.createEngine({ catalog: TestCatalog });
  assert.equal(inst.MODULE_VERSION, '2026.12.13.3');
  assert.equal(typeof inst.evaluateQuickMarkerGpsFix, 'function');
  assert.equal(typeof inst.hasTrustworthyLocation, 'function');
  assert.equal(Engine.GPS_VALIDITY_RULES.FRESH_MAX_AGE_MS, 15000);
  assert.equal(Engine.GPS_VALIDITY_RULES.UNKNOWN_SPEED_ASSUMED_MPS, 11.2);
  assert.equal(Engine.GPS_VALIDITY_RULES.TRUSTWORTHY_OBS_MAX_ACCURACY_METERS, 250);
});

test('DEFAULT_RANKING_WEIGHTS matches specification', () => {
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.outingWeight, 4.0);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.dayWeight, 2.5);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.encounterWeight, 1.5);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.recencyWeight, 2.0);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.recencyHalfLifeFraction, 0.35);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.minHalfLifeDays, 3);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.geoRelevanceMultiplier, 1.25);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.encounterWindowMinutes, 10);
  assert.equal(Engine.DEFAULT_RANKING_WEIGHTS.encounterDistanceMiles, 0.25);
});

test('formatLocalMonthDay formats MM-DD in local calendar time', () => {
  assert.equal(Engine.formatLocalMonthDay(localTimestamp(2026, 1, 5, 0, 5)), '01-05');
  assert.equal(Engine.formatLocalMonthDay(localTimestamp(2024, 2, 29, 23, 59)), '02-29');
  assert.equal(Engine.formatLocalMonthDay(localTimestamp(2026, 12, 20, 14, 0)), '12-20');
});

test('isMonthDayInRange handles same-year, cross-year, and leap day 02-29', () => {
  // Cross-year winter range 11-15 -> 03-15
  assert.equal(Engine.isMonthDayInRange('12-20', '11-15', '03-15'), true);
  assert.equal(Engine.isMonthDayInRange('01-10', '11-15', '03-15'), true);
  assert.equal(Engine.isMonthDayInRange('03-15', '11-15', '03-15'), true);
  assert.equal(Engine.isMonthDayInRange('11-15', '11-15', '03-15'), true);
  assert.equal(Engine.isMonthDayInRange('03-16', '11-15', '03-15'), false);
  assert.equal(Engine.isMonthDayInRange('11-14', '11-15', '03-15'), false);
  assert.equal(Engine.isMonthDayInRange('02-29', '11-15', '03-15'), true);

  // Same-year range
  assert.equal(Engine.isMonthDayInRange('03-16', '03-16', '05-31'), true);
  assert.equal(Engine.isMonthDayInRange('04-15', '03-16', '05-31'), true);
  assert.equal(Engine.isMonthDayInRange('05-31', '03-16', '05-31'), true);
  assert.equal(Engine.isMonthDayInRange('06-01', '03-16', '05-31'), false);

  // Leap day edge cases
  assert.equal(Engine.isMonthDayInRange('02-29', '01-01', '02-28'), true);
  assert.equal(Engine.isMonthDayInRange('02-29', '12-01', '02-28'), true);
  assert.equal(Engine.isMonthDayInRange('02-29', '03-01', '02-28'), true);
  assert.equal(Engine.isMonthDayInRange('02-29', '03-01', '01-31'), false);
  assert.equal(Engine.isMonthDayInRange('02-29', '03-01', '05-31'), false);
  assert.equal(Engine.isMonthDayInRange('02-29', '02-29', '05-31'), true);
  assert.equal(Engine.isMonthDayInRange('02-28', '02-29', '05-31'), false);
  assert.equal(Engine.isMonthDayInRange('03-01', '02-29', '05-31'), true);
});

test('rangeSpanDays computes inclusive 365-day span', () => {
  assert.equal(Engine.rangeSpanDays('01-01', '01-01'), 1);
  assert.equal(Engine.rangeSpanDays('01-01', '12-31'), 365);
  assert.equal(Engine.rangeSpanDays('11-15', '03-15'), 121);
  assert.equal(Engine.rangeSpanDays('12-31', '01-01'), 2);
});

test('resolveSeasonalProfile handles activation, overlap tie-breakers, manual override, and fallbacks', () => {
  const winterTs = localTimestamp(2026, 12, 20, 10, 0);
  const resArea = Engine.resolveSeasonalProfile({
    profiles: TEST_PROFILES,
    areaId: 'gibson_lake',
    nowMs: winterTs,
    catalog: TestCatalog
  });
  assert.equal(resArea.profile.id, 'gibson_winter_waterfowl');
  assert.notEqual(resArea.matchReason, 'manual_override');

  // Manual override wins even out-of-season / different area
  const resManual = Engine.resolveSeasonalProfile({
    profiles: TEST_PROFILES,
    areaId: 'gibson_lake',
    nowMs: winterTs,
    manualProfileId: 'gibson_spring_migration',
    catalog: TestCatalog
  });
  assert.equal(resManual.profile.id, 'gibson_spring_migration');
  assert.equal(resManual.matchReason, 'manual_override');

  // Overlap resolution: priority desc -> narrower span asc -> non-isFallback -> id ASCII asc
  const overlapProfiles = [
    { id: 'z_wide', areaId: 'gibson_lake', startMonthDay: '01-01', endMonthDay: '12-31', priority: 10, isFallback: false, markers: [] },
    { id: 'b_narrow_fb', areaId: 'gibson_lake', startMonthDay: '12-01', endMonthDay: '12-31', priority: 10, isFallback: true, markers: [] },
    { id: 'c_narrow_nonfb', areaId: 'gibson_lake', startMonthDay: '12-01', endMonthDay: '12-31', priority: 10, isFallback: false, markers: [] },
    { id: 'a_narrow_nonfb', areaId: 'gibson_lake', startMonthDay: '12-01', endMonthDay: '12-31', priority: 10, isFallback: false, markers: [] },
    { id: 'low_pri', areaId: 'gibson_lake', startMonthDay: '12-19', endMonthDay: '12-21', priority: 5, isFallback: false, markers: [] }
  ];
  const resOverlap = Engine.resolveSeasonalProfile({
    profiles: overlapProfiles,
    areaId: 'gibson_lake',
    nowMs: winterTs,
    catalog: TestCatalog
  });
  assert.equal(resOverlap.profile.id, 'a_narrow_nonfb');

  // Missing-profile fallback chain -> fallbackProfileId -> first profile -> synthetic_general
  const resFallbackId = Engine.resolveSeasonalProfile({
    profiles: [{ id: 'only_summer', areaId: 'patoka_nwr', startMonthDay: '06-01', endMonthDay: '08-31', markers: ['mallard'] }],
    areaId: 'gibson_lake',
    nowMs: winterTs,
    fallbackProfileId: 'only_summer',
    catalog: TestCatalog
  });
  assert.equal(resFallbackId.profile.id, 'only_summer');

  const resSynthetic = Engine.resolveSeasonalProfile({
    profiles: [],
    areaId: 'gibson_lake',
    nowMs: winterTs,
    catalog: TestCatalog
  });
  assert.equal(resSynthetic.profile.id, 'synthetic_general');
  assert.equal(resSynthetic.profile.areaId, 'general');
  assert.deepEqual(resSynthetic.profile.markers, TestCatalog.GENERAL_FALLBACK_MARKERS);
});

// ---------------------------------------------------------------------------
// 2. Geographic Relevance Tests
// ---------------------------------------------------------------------------
test('haversineMiles and resolveEffectiveArea cover user, GPS, 6h history, and fallback', () => {
  assert.equal(Engine.haversineMiles(38.374, -87.768, 38.374, -87.768), 0);
  const distGibsonToPatoka = Engine.haversineMiles(38.374, -87.768, 38.366, -87.350);
  assert(distGibsonToPatoka > 20 && distGibsonToPatoka < 25, 'Gibson to Patoka ~22.7 mi');

  const nowMs = localTimestamp(2026, 12, 20, 12, 0);

  // Explicit user selection
  const userArea = Engine.resolveEffectiveArea({
    areas: TEST_AREAS,
    selectedAreaId: 'patoka_nwr',
    currentFix: { latitude: 38.374, longitude: -87.768 },
    nowMs
  });
  assert.equal(userArea.id, 'patoka_nwr');
  assert.equal(userArea.resolutionSource, 'user_selected');

  // GPS inferred (closer area wins when overlapping; Cane Ridge & Gibson Lake overlap near Cane Ridge)
  const gpsArea = Engine.resolveEffectiveArea({
    areas: TEST_AREAS,
    selectedAreaId: 'auto',
    currentFix: { latitude: 38.339, longitude: -87.797 },
    nowMs
  });
  assert.equal(gpsArea.id, 'cane_ridge');
  assert.equal(gpsArea.resolutionSource, 'gps_inferred');
  assert(gpsArea.distanceMiles < 0.2);

  // Recent observation history within 6 hours inferred when GPS missing
  const histArea = Engine.resolveEffectiveArea({
    areas: TEST_AREAS,
    selectedAreaId: 'auto',
    currentFix: null,
    recentObservations: [
      { localId: 'old', startedAt: nowMs - 7 * MS_HOUR, latitude: 38.366, longitude: -87.350 },
      { localId: 'recent_gibson', startedAt: nowMs - 2 * MS_HOUR, latitude: 38.375, longitude: -87.769 },
      { localId: 'deleted_newer', deleted: true, startedAt: nowMs - 1 * MS_HOUR, latitude: 38.366, longitude: -87.350 }
    ],
    nowMs
  });
  assert.equal(histArea.id, 'gibson_lake');
  assert.equal(histArea.resolutionSource, 'recent_history_inferred');

  // General fallback when nothing matches
  const fallbackArea = Engine.resolveEffectiveArea({
    areas: TEST_AREAS,
    selectedAreaId: 'auto',
    currentFix: { latitude: 40.0, longitude: -85.0 },
    recentObservations: [
      { localId: 'too_old', startedAt: nowMs - 6 * MS_HOUR - 1, latitude: 38.374, longitude: -87.768 }
    ],
    nowMs
  });
  assert.equal(fallbackArea.id, 'general');
  assert.equal(fallbackArea.resolutionSource, 'general_fallback');
});

test('matchObservationToArea matches by quickMarkerAreaId, outing.areaId, GPS radius, and keyword fallback when lacking coords', () => {
  const gibson = TEST_AREAS[0];
  const contextMaps = {
    outingsById: new Map([
      ['out_area', { localOutingId: 'out_area', areaId: 'gibson_lake', name: 'Morning drive' }],
      ['out_kw', { localOutingId: 'out_kw', name: 'Gibson Dike Walk' }]
    ]),
    tripsById: {
      trip_kw: { tripLocalId: 'trip_kw', title: 'Winter Lake Survey' }
    }
  };

  assert.equal(Engine.matchObservationToArea({ quickMarkerAreaId: 'gibson_lake' }, gibson, contextMaps), true);
  assert.equal(Engine.matchObservationToArea({ outingLocalId: 'out_area' }, gibson, contextMaps), true);
  assert.equal(Engine.matchObservationToArea({ latitude: 38.375, longitude: -87.765 }, gibson, contextMaps), true);
  assert.equal(Engine.matchObservationToArea({ outingLocalId: 'out_kw', latitude: null, longitude: null }, gibson, contextMaps), true);
  assert.equal(Engine.matchObservationToArea({ tripLocalId: 'trip_kw', latitude: null, longitude: null }, gibson, contextMaps), true);

  // Coords outside radius must NOT be overridden by outing keyword
  assert.equal(Engine.matchObservationToArea({ outingLocalId: 'out_kw', latitude: 38.366, longitude: -87.350 }, gibson, contextMaps), false);
});

// ---------------------------------------------------------------------------
// 3. Lookback Filtering, Exact Boundaries, Sources & Deduplication
// ---------------------------------------------------------------------------
test('prepareAdaptiveObservations handles lookback boundaries, sources, exclusions, and local+remote dedup', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const lookbackDays = 14;
  const minBoundary = nowMs - lookbackDays * MS_DAY;

  const localObservations = [
    { localId: 'exact_min', startedAt: minBoundary, subjectCommonName: 'Bald Eagle', observationSource: 'voice' },
    { localId: 'too_old', startedAt: minBoundary - 1, subjectCommonName: 'Bald Eagle', observationSource: 'voice' },
    { localId: 'exact_max', startedAt: nowMs + 60000, subjectCommonName: 'Mallard', observationSource: 'photo_import' },
    { localId: 'too_future', startedAt: nowMs + 60001, subjectCommonName: 'Mallard', observationSource: 'photo_import' },
    { localId: 'field_mark_ok', createdAt: nowMs - 2 * MS_DAY, subjectCommonName: 'Great Blue Heron', observationSource: 'field_mark' },
    { localId: 'qm_ok', timestamp: nowMs - 1 * MS_DAY, quickMarkerId: 'broad_eagle', observationSource: 'quick_marker' },
    { localId: 'deleted_flag', deleted: true, startedAt: nowMs - MS_DAY, subjectCommonName: 'Snow Goose' },
    { localId: 'deleted_at', deletedAt: nowMs - 1000, startedAt: nowMs - MS_DAY, subjectCommonName: 'Snow Goose' },
    { localId: 'deleted_synced', deleted: true, backendObservationId: 'srv_del', startedAt: nowMs - MS_DAY, subjectCommonName: 'Snow Goose' },
    { localId: 'weather_row', startedAt: nowMs - MS_DAY, category: 'weather', subjectCommonName: 'Cloudy' },
    { localId: 'habitat_row', startedAt: nowMs - MS_DAY, category: 'habitat', subjectCommonName: 'Wetland' },
    { localId: 'unidentified_row', startedAt: nowMs - MS_DAY, subjectCommonName: null },
    { localId: 'synced_local', backendObservationId: 'srv_100', startedAt: nowMs - 3 * MS_DAY, subjectCommonName: 'Canada Goose', observationSource: 'quick_marker' }
  ];

  const remoteObservations = [
    // Duplicate by localId
    { id: 'srv_dup_local', localId: 'exact_min', startedAt: minBoundary, subjectCommonName: 'Bald Eagle' },
    // Duplicate by backendObservationId / id
    { id: 'srv_100', startedAt: nowMs - 3 * MS_DAY, subjectCommonName: 'Canada Goose' },
    // Locally deleted record still present on server -> must remain suppressed
    { id: 'srv_del', startedAt: nowMs - MS_DAY, subjectCommonName: 'Snow Goose' },
    // Truly new remote observation (only on server)
    { id: 'srv_200', startedAt: nowMs - 4 * MS_DAY, subjectCommonName: 'Sandhill Crane' },
    // Duplicate remote inside remote array
    { id: 'srv_200', startedAt: nowMs - 4 * MS_DAY, subjectCommonName: 'Sandhill Crane' }
  ];

  const prepared = Engine.prepareAdaptiveObservations({
    localObservations,
    remoteObservations,
    lookbackDays,
    nowMs,
    catalog: TestCatalog
  });

  assert.equal(prepared.remoteIncludedCount, 1);
  // Eligible local: exact_min, exact_max, field_mark_ok, qm_ok, synced_local (5) + 1 remote (srv_200) = 6
  assert.equal(prepared.records.length, 6);
  const sources = new Set(prepared.records.map(r => r.sourceType));
  assert(sources.has('voice'));
  assert(sources.has('photo_import'));
  assert(sources.has('field_mark'));
  assert(sources.has('quick_marker'));
});

test('Configurable 7/14/30/60/90 lookback windows filter accurately', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const obs = [
    { localId: 'd5', startedAt: nowMs - 5 * MS_DAY, subjectCommonName: 'Bald Eagle' },
    { localId: 'd10', startedAt: nowMs - 10 * MS_DAY, subjectCommonName: 'Snow Goose' },
    { localId: 'd25', startedAt: nowMs - 25 * MS_DAY, subjectCommonName: 'Mallard' },
    { localId: 'd45', startedAt: nowMs - 45 * MS_DAY, subjectCommonName: 'Sandhill Crane' },
    { localId: 'd75', startedAt: nowMs - 75 * MS_DAY, subjectCommonName: 'River Otter' }
  ];

  for (const [days, expected] of [[7, 1], [14, 2], [30, 3], [60, 4], [90, 5]]) {
    const res = Engine.prepareAdaptiveObservations({
      localObservations: obs,
      lookbackDays: days,
      nowMs,
      catalog: TestCatalog
    });
    assert.equal(res.records.length, expected, `lookbackDays=${days} expected ${expected}`);
  }
});

// ---------------------------------------------------------------------------
// 4. Encounter Grouping, Ranking, Anti-Inflation & Tie-Breaking
// ---------------------------------------------------------------------------
test('Distinct outing frequency beats single-outing high animal count (5,000 geese vs 10 eagle outings)', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const observations = [
    // 5,000 Snow Geese in 1 sighting on 1 outing
    { localId: 'geese_flock', startedAt: nowMs - 1 * MS_DAY, outingLocalId: 'out_g1', subjectCommonName: 'Snow Goose', count: 5000 }
  ];
  for (let i = 1; i <= 10; i++) {
    observations.push({
      localId: 'eagle_' + i,
      startedAt: nowMs - i * MS_DAY,
      outingLocalId: 'out_e' + i,
      subjectCommonName: 'Bald Eagle',
      count: 1
    });
  }

  const prepared = Engine.prepareAdaptiveObservations({ localObservations: observations, lookbackDays: 30, nowMs, catalog: TestCatalog });
  const ranked = Engine.rankAdaptiveCandidates({ records: prepared.records, area: TEST_AREAS[3], lookbackDays: 30, nowMs });

  assert.equal(ranked[0].canonicalKey, 'species:bald_eagle');
  assert.equal(ranked[0].distinctOutings, 10);
  assert.equal(ranked[1].canonicalKey, 'species:snow_goose');
  assert.equal(ranked[1].distinctOutings, 1);
  assert(ranked[0].score > ranked[1].score);
});

test('20 rapid Quick Marker taps within 2 minutes collapse into 1 encounter and do not outrank multi-outing species', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const observations = [];
  for (let i = 0; i < 20; i++) {
    observations.push({
      localId: 'tap_' + i,
      startedAt: nowMs - 2 * MS_MIN + i * 5000,
      outingLocalId: 'out_spam',
      subjectCommonName: 'Canada Goose',
      observationSource: 'quick_marker'
    });
  }
  // White-tailed Deer seen across 3 outings / 3 days
  for (let d = 1; d <= 3; d++) {
    observations.push({
      localId: 'deer_' + d,
      startedAt: nowMs - d * MS_DAY,
      outingLocalId: 'out_d' + d,
      subjectCommonName: 'White-tailed Deer',
      observationSource: 'quick_marker'
    });
  }

  const prepared = Engine.prepareAdaptiveObservations({ localObservations: observations, lookbackDays: 30, nowMs, catalog: TestCatalog });
  const ranked = Engine.rankAdaptiveCandidates({ records: prepared.records, area: TEST_AREAS[3], lookbackDays: 30, nowMs });

  assert.equal(ranked[0].canonicalKey, 'species:white_tailed_deer');
  const goose = ranked.find(c => c.canonicalKey === 'species:canada_goose');
  assert.equal(goose.observationCount, 20);
  assert.equal(goose.encounterCount, 1);
  assert.equal(goose.distinctOutings, 1);
});

test('Encounter grouping splits by >10min gap or (>0.25mi AND different outing), not within 10min on same outing', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const obs = [
    // Tap 1 & Tap 2: 3 min apart, >0.5 mi apart, SAME outing -> 1 encounter
    { localId: 's1', startedAt: nowMs - 40 * MS_MIN, outingLocalId: 'o1', latitude: 38.370, longitude: -87.770, subjectCommonName: 'Bald Eagle' },
    { localId: 's2', startedAt: nowMs - 37 * MS_MIN, outingLocalId: 'o1', latitude: 38.385, longitude: -87.770, subjectCommonName: 'Bald Eagle' },
    // Tap 3: 3 min after Tap 2, >0.5 mi apart, DIFFERENT outing -> splits -> encounter 2
    { localId: 's3', startedAt: nowMs - 34 * MS_MIN, outingLocalId: 'o2', latitude: 38.370, longitude: -87.770, subjectCommonName: 'Bald Eagle' },
    // Tap 4: 11 min after Tap 3, same coords -> time gap > 10 min -> encounter 3
    { localId: 's4', startedAt: nowMs - 23 * MS_MIN, outingLocalId: 'o2', latitude: 38.370, longitude: -87.770, subjectCommonName: 'Bald Eagle' }
  ];

  const prepared = Engine.prepareAdaptiveObservations({ localObservations: obs, lookbackDays: 30, nowMs, catalog: TestCatalog });
  const ranked = Engine.rankAdaptiveCandidates({ records: prepared.records, area: TEST_AREAS[3], lookbackDays: 30, nowMs });

  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].encounterCount, 3);
  assert.equal(ranked[0].distinctOutings, 2);
});

test('Recency weighting breaks ties, geo boost prioritizes local area, and ASCII tie-breaks identically scored keys', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);

  // Recency tie-breaker
  const recencyObs = [
    { localId: 'r_older', startedAt: nowMs - 20 * MS_DAY, outingLocalId: 'o_old', subjectCommonName: 'Mallard' },
    { localId: 'r_newer', startedAt: nowMs - 1 * MS_DAY, outingLocalId: 'o_new', subjectCommonName: 'Sandhill Crane' }
  ];
  const recRanked = Engine.rankAdaptiveCandidates({
    records: Engine.prepareAdaptiveObservations({ localObservations: recencyObs, lookbackDays: 30, nowMs, catalog: TestCatalog }).records,
    area: TEST_AREAS[3],
    lookbackDays: 30,
    nowMs
  });
  assert.equal(recRanked[0].canonicalKey, 'species:sandhill_crane');
  assert.equal(recRanked[1].canonicalKey, 'species:mallard');

  // Geo relevance boost (same outings/days/recency, one local to Gibson Lake, one distant)
  const geoObs = [
    { localId: 'g_away', startedAt: nowMs - 2 * MS_DAY, outingLocalId: 'o1', latitude: 38.366, longitude: -87.350, subjectCommonName: 'Mallard' },
    { localId: 'g_here', startedAt: nowMs - 2 * MS_DAY, outingLocalId: 'o2', latitude: 38.374, longitude: -87.768, subjectCommonName: 'Great Blue Heron' }
  ];
  const geoRanked = Engine.rankAdaptiveCandidates({
    records: Engine.prepareAdaptiveObservations({ localObservations: geoObs, lookbackDays: 30, nowMs, catalog: TestCatalog }).records,
    area: TEST_AREAS[0], // gibson_lake
    lookbackDays: 30,
    nowMs
  });
  assert.equal(geoRanked[0].canonicalKey, 'species:great_blue_heron');
  assert.equal(geoRanked[0].isLocal, true);
  assert.equal(geoRanked[1].isLocal, false);

  // Exact identical stats -> ASCII key tie-breaker ('species:bald_eagle' < 'species:white_tailed_deer')
  const tieObs = [
    { localId: 't_z', startedAt: nowMs - 2 * MS_DAY, outingLocalId: 'o1', subjectCommonName: 'White-tailed Deer' },
    { localId: 't_a', startedAt: nowMs - 2 * MS_DAY, outingLocalId: 'o1', subjectCommonName: 'Bald Eagle' }
  ];
  const tieRanked = Engine.rankAdaptiveCandidates({
    records: Engine.prepareAdaptiveObservations({ localObservations: tieObs, lookbackDays: 30, nowMs, catalog: TestCatalog }).records,
    area: TEST_AREAS[3],
    lookbackDays: 30,
    nowMs
  });
  assert.equal(tieRanked[0].canonicalKey, 'species:bald_eagle');
  assert.equal(tieRanked[1].canonicalKey, 'species:white_tailed_deer');
});

test('Broad vs species separation preserves Eagle and Bald Eagle separately without fabricating scientific names', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const obs = [
    { localId: 'b1', startedAt: nowMs - 1 * MS_DAY, outingLocalId: 'o1', subjectCommonName: 'Eagle' },
    { localId: 's1', startedAt: nowMs - 1 * MS_DAY, outingLocalId: 'o1', subjectCommonName: 'Bald Eagle' }
  ];
  const prepared = Engine.prepareAdaptiveObservations({ localObservations: obs, lookbackDays: 30, nowMs, catalog: TestCatalog });
  const ranked = Engine.rankAdaptiveCandidates({ records: prepared.records, area: TEST_AREAS[3], lookbackDays: 30, nowMs });

  assert.equal(ranked.length, 2);
  const broad = ranked.find(c => c.canonicalKey === 'broad:eagle');
  const species = ranked.find(c => c.canonicalKey === 'species:bald_eagle');
  assert(broad && species);
  assert.equal(broad.identity.scientificName, null);
  assert.equal(species.identity.scientificName, 'Haliaeetus leucocephalus');
});

// ---------------------------------------------------------------------------
// 5. Slot Selection, Modes, Fallbacks & Inter-Outing Stability
// ---------------------------------------------------------------------------
test('resolveQuickMarkers honors pinned Tier 1, excluded suppression, global fallback, and seasonal fallback', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);

  // Empty history -> seasonal fallback fills all 6 slots
  const emptyRes = Engine.resolveQuickMarkers({
    mode: 'adaptive',
    buttonCount: 6,
    nowMs,
    areas: TEST_AREAS,
    selectedAreaId: 'gibson_lake',
    profiles: TEST_PROFILES,
    localObservations: [],
    catalog: TestCatalog
  });
  assert.equal(emptyRes.markers.length, 6);
  assert.equal(emptyRes.diagnostics.totalEligibleObservations, 0);
  assert.equal(emptyRes.diagnostics.usedSeasonalFallback, true);
  assert.equal(emptyRes.diagnostics.usedGlobalFallback, false);
  assert(emptyRes.markers.every(m => m.sourceTier === 'seasonal_template'));
  assert(emptyRes.markers.every(m => typeof m.explanation === 'string' && m.explanation.length > 0));

  // Local insufficient (1 local, 1 global) + pinned + excluded -> pinned first, local second, global third, seasonal fills rest
  const mixedRes = Engine.resolveQuickMarkers({
    mode: 'adaptive',
    buttonCount: 6,
    lookbackDays: 30,
    nowMs,
    areas: TEST_AREAS,
    selectedAreaId: 'gibson_lake',
    profiles: TEST_PROFILES,
    pinnedIds: ['eastern_box_turtle'],
    excludedIds: ['snow_goose', 'mallard'],
    localObservations: [
      { localId: 'loc1', startedAt: nowMs - MS_DAY, outingLocalId: 'o1', latitude: 38.374, longitude: -87.768, subjectCommonName: 'Great Blue Heron' },
      { localId: 'loc_excl', startedAt: nowMs - MS_DAY, outingLocalId: 'o1', latitude: 38.374, longitude: -87.768, subjectCommonName: 'Snow Goose' },
      { localId: 'glob1', startedAt: nowMs - MS_DAY, outingLocalId: 'o2', latitude: 38.366, longitude: -87.350, subjectCommonName: 'River Otter' }
    ],
    catalog: TestCatalog
  });

  assert.equal(mixedRes.markers.length, 6);
  assert.equal(mixedRes.markers[0].canonicalKey, 'species:eastern_box_turtle');
  assert.equal(mixedRes.markers[0].sourceTier, 'pinned');
  assert.equal(mixedRes.markers[1].canonicalKey, 'species:great_blue_heron');
  assert.equal(mixedRes.markers[1].sourceTier, 'adaptive_local');
  assert.equal(mixedRes.markers[2].canonicalKey, 'species:river_otter');
  assert.equal(mixedRes.markers[2].sourceTier, 'adaptive_global');
  assert(!mixedRes.markers.some(m => m.id === 'snow_goose' || m.id === 'mallard'));
  assert.equal(mixedRes.diagnostics.usedGlobalFallback, true);
  assert.equal(mixedRes.diagnostics.usedSeasonalFallback, true);
  assert.equal(mixedRes.diagnostics.localCandidateCount, 2);
  assert.equal(mixedRes.diagnostics.candidateCount, 3);
});

test('Manual mode uses exact manualIds with no auto-backfill when empty, and buttonCount clamps 1..12', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const emptyManual = Engine.resolveQuickMarkers({
    mode: 'manual',
    manualIds: [],
    buttonCount: 6,
    nowMs,
    catalog: TestCatalog
  });
  assert.equal(emptyManual.markers.length, 0);

  const manualThree = Engine.resolveQuickMarkers({
    mode: 'manual',
    manualIds: ['bald_eagle', 'broad_eagle', 'bald_eagle', 'white_tailed_deer'],
    buttonCount: 15, // clamped to 12
    nowMs,
    catalog: TestCatalog
  });
  assert.equal(manualThree.buttonCount, 12);
  assert.equal(manualThree.markers.length, 3);
  assert.deepEqual(manualThree.markers.map(m => m.id), ['bald_eagle', 'broad_eagle', 'white_tailed_deer']);

  const manualNine = Engine.resolveQuickMarkers({
    mode: 'manual',
    manualIds: ['bald_eagle', 'broad_eagle'],
    buttonCount: 9,
    nowMs,
    catalog: TestCatalog
  });
  assert.equal(manualNine.buttonCount, 9);

  const minClamp = Engine.resolveQuickMarkers({
    mode: 'seasonal',
    buttonCount: 0,
    nowMs,
    areas: TEST_AREAS,
    profiles: TEST_PROFILES,
    catalog: TestCatalog
  });
  assert.equal(minClamp.buttonCount, 1);
  assert.equal(minClamp.markers.length, 1);
});

test('stabilizeSlotPositions keeps retained markers at their prior slot indices across outings', () => {
  const initial = [
    { id: 'a', canonicalKey: 'species:a' },
    { id: 'b', canonicalKey: 'species:b' },
    { id: 'c', canonicalKey: 'species:c' },
    { id: 'd', canonicalKey: 'species:d' },
    { id: 'e', canonicalKey: 'species:e' },
    { id: 'f', canonicalKey: 'species:f' }
  ];
  const prevSlotIds = initial.map(m => m.canonicalKey);

  // Next outing: 'b' and 'e' dropped out, 'x' and 'y' entered (ranked high)
  const nextSelected = [
    { id: 'x', canonicalKey: 'species:x' },
    { id: 'a', canonicalKey: 'species:a' },
    { id: 'y', canonicalKey: 'species:y' },
    { id: 'c', canonicalKey: 'species:c' },
    { id: 'd', canonicalKey: 'species:d' },
    { id: 'f', canonicalKey: 'species:f' }
  ];

  const stabilized = Engine.stabilizeSlotPositions(nextSelected, prevSlotIds, 6);
  assert.deepEqual(
    stabilized.map(m => m.canonicalKey),
    ['species:a', 'species:x', 'species:c', 'species:d', 'species:y', 'species:f']
  );
  assert.deepEqual(stabilized.map(m => m.slotIndex), [0, 1, 2, 3, 4, 5]);
});

test('12-marker resolution (Adaptive, Seasonal, Manual) and slot stability for 6->12, 12->6, and inter-outing 12-slot updates', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);

  // 6 -> 12 preserves slots 0..5 in place and appends new markers into 6..11
  const sixPrev = ['species:a', 'species:b', 'species:c', 'species:d', 'species:e', 'species:f'];
  const twelveInput = [
    { id: 'g', canonicalKey: 'species:g' },
    { id: 'f', canonicalKey: 'species:f' },
    { id: 'h', canonicalKey: 'species:h' },
    { id: 'e', canonicalKey: 'species:e' },
    { id: 'i', canonicalKey: 'species:i' },
    { id: 'd', canonicalKey: 'species:d' },
    { id: 'j', canonicalKey: 'species:j' },
    { id: 'c', canonicalKey: 'species:c' },
    { id: 'k', canonicalKey: 'species:k' },
    { id: 'b', canonicalKey: 'species:b' },
    { id: 'l', canonicalKey: 'species:l' },
    { id: 'a', canonicalKey: 'species:a' }
  ];
  const expanded = Engine.stabilizeSlotPositions(twelveInput, sixPrev, 12);
  assert.equal(expanded.length, 12);
  assert.deepEqual(expanded.slice(0, 6).map(m => m.canonicalKey), sixPrev);
  assert.deepEqual(
    expanded.slice(6).map(m => m.canonicalKey),
    ['species:g', 'species:h', 'species:i', 'species:j', 'species:k', 'species:l']
  );
  assert.deepEqual(expanded.map(m => m.slotIndex), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

  // 12 -> 6 preserves retained markers within slots 0..5 in place
  const twelvePrev = expanded.map(m => m.canonicalKey);
  const sixSubset = [
    { id: 'd', canonicalKey: 'species:d' },
    { id: 'a', canonicalKey: 'species:a' },
    { id: 'z', canonicalKey: 'species:z' },
    { id: 'c', canonicalKey: 'species:c' },
    { id: 'f', canonicalKey: 'species:f' },
    { id: 'b', canonicalKey: 'species:b' }
  ];
  const shrunk = Engine.stabilizeSlotPositions(sixSubset, twelvePrev, 6);
  assert.equal(shrunk.length, 6);
  assert.deepEqual(
    shrunk.map(m => m.canonicalKey),
    ['species:a', 'species:b', 'species:c', 'species:d', 'species:z', 'species:f']
  );
  assert.deepEqual(shrunk.map(m => m.slotIndex), [0, 1, 2, 3, 4, 5]);

  // Inter-outing 12-slot stabilization keeps retained slots fixed when others drop out
  const nextTwelve = expanded
    .filter(m => m.id !== 'c' && m.id !== 'j')
    .concat([
      { id: 'm', canonicalKey: 'species:m' },
      { id: 'n', canonicalKey: 'species:n' }
    ]);
  const interOuting = Engine.stabilizeSlotPositions(nextTwelve, twelvePrev, 12);
  assert.equal(interOuting.length, 12);
  assert.equal(interOuting[0].canonicalKey, 'species:a');
  assert.equal(interOuting[2].canonicalKey, 'species:m');
  assert.equal(interOuting[5].canonicalKey, 'species:f');
  assert.equal(interOuting[9].canonicalKey, 'species:n');
  assert.equal(interOuting[11].canonicalKey, 'species:l');

  // Adaptive, Seasonal, and Manual modes with 12 markers using TEST_MARKERS
  const expandedTestCatalog = Object.assign({}, TestCatalog, {
    GENERAL_FALLBACK_MARKERS: TEST_MARKERS.slice(0, 13).map(m => m.id)
  });

  const adaptive12 = Engine.resolveQuickMarkers({
    mode: 'adaptive',
    buttonCount: 12,
    nowMs,
    areas: TEST_AREAS,
    selectedAreaId: 'gibson_lake',
    profiles: TEST_PROFILES,
    localObservations: [],
    catalog: expandedTestCatalog
  });
  assert.equal(adaptive12.buttonCount, 12);
  assert.equal(adaptive12.markers.length, 12);
  assert.equal(new Set(adaptive12.markers.map(m => m.canonicalKey)).size, 12);

  const seasonal12 = Engine.resolveQuickMarkers({
    mode: 'seasonal',
    buttonCount: 12,
    nowMs,
    areas: TEST_AREAS,
    selectedAreaId: 'gibson_lake',
    profiles: TEST_PROFILES,
    catalog: expandedTestCatalog
  });
  assert.equal(seasonal12.buttonCount, 12);
  assert.equal(seasonal12.markers.length, 12);
  assert.equal(new Set(seasonal12.markers.map(m => m.canonicalKey)).size, 12);

  const manualIds12 = TEST_MARKERS.slice(0, 12).map(m => m.id);
  const manual12 = Engine.resolveQuickMarkers({
    mode: 'manual',
    buttonCount: 12,
    manualIds: manualIds12,
    nowMs,
    catalog: expandedTestCatalog
  });
  assert.equal(manual12.buttonCount, 12);
  assert.equal(manual12.markers.length, 12);
  assert.equal(new Set(manual12.markers.map(m => m.canonicalKey)).size, 12);
  assert.deepEqual(manual12.markers.map(m => m.id), manualIds12);
});

// ---------------------------------------------------------------------------
// 6. Real Catalog Integration (runs when wfr-quick-markers-catalog.js exists)
// ---------------------------------------------------------------------------
const catalogPath = path.join(__dirname, '..', 'wfr-quick-markers-catalog.js');
if (fs.existsSync(catalogPath)) {
  test('Integration with wfr-quick-markers-catalog.js default require', () => {
    const RealCatalog = require(catalogPath);
    assert.equal(typeof RealCatalog.normalizeWildlifeIdentity, 'function');
    assert(Array.isArray(RealCatalog.GENERAL_FALLBACK_MARKERS));
    assert(RealCatalog.GENERAL_FALLBACK_MARKERS.length >= 6);

    const nowMs = localTimestamp(2026, 12, 20, 12, 0);
    const res = Engine.resolveQuickMarkers({
      mode: 'adaptive',
      buttonCount: 6,
      nowMs,
      localObservations: [
        { localId: 'real_1', startedAt: nowMs - MS_DAY, outingLocalId: 'o1', subjectCommonName: 'Bald Eagle' },
        { localId: 'real_2', startedAt: nowMs - MS_DAY, outingLocalId: 'o1', subjectCommonName: 'Eagle' },
        { localId: 'real_w', startedAt: nowMs - MS_DAY, outingLocalId: 'o1', category: 'weather', subjectCommonName: 'Sunny' }
      ]
    });

    assert.equal(res.markers.length, 6);
    assert.equal(res.diagnostics.totalEligibleObservations, 2);
    const nameOf = c => c.identity.label || c.identity.commonName || '';
    const eagleCand = res.candidates.find(c => /^eagle$/i.test(nameOf(c)) && c.identity.scientificName === null);
    const baldCand = res.candidates.find(c => /bald eagle/i.test(nameOf(c)));
    assert(eagleCand, 'Broad Eagle candidate preserved separately');
    assert(baldCand, 'Bald Eagle species candidate preserved separately');
    assert.equal(eagleCand.identity.scientificName, null);

    // Also verify integration with Catalog.createDefaultConfig() and customMarkers object map
    const cfg = RealCatalog.createDefaultConfig();
    cfg.selectedAreaId = 'gibson_lake';
    cfg.customMarkers = {
      'custom:bobcat': {
        id: 'custom:bobcat',
        canonicalKey: 'custom:bobcat',
        label: 'Bobcat',
        scientificName: 'Lynx rufus',
        category: 'mammal',
        icon: 'mammal_general'
      }
    };
    cfg.pinnedIds = ['custom:bobcat'];
    const cfgRes = Engine.resolveQuickMarkers({
      config: cfg,
      nowMs,
      localObservations: [
        { localId: 'c1', startedAt: nowMs - MS_DAY, outingLocalId: 'o1', quickMarkerId: 'custom:bobcat' }
      ]
    });
    assert.equal(cfgRes.area.id, 'gibson_lake');
    assert.equal(cfgRes.markers.length, 6);
    assert.equal(cfgRes.markers[0].canonicalKey, 'custom:bobcat');
    assert.equal(cfgRes.markers[0].sourceTier, 'pinned');

    // Verify 12-marker resolution with RealCatalog (GENERAL_FALLBACK_MARKERS has 13 entries)
    assert(RealCatalog.GENERAL_FALLBACK_MARKERS.length >= 12);
    const realAdaptive12 = Engine.resolveQuickMarkers({
      mode: 'adaptive',
      buttonCount: 12,
      nowMs,
      localObservations: []
    });
    assert.equal(realAdaptive12.buttonCount, 12);
    assert.equal(realAdaptive12.markers.length, 12);
    assert.equal(new Set(realAdaptive12.markers.map(m => m.canonicalKey)).size, 12);

    const realSeasonal12 = Engine.resolveQuickMarkers({
      mode: 'seasonal',
      buttonCount: 12,
      nowMs
    });
    assert.equal(realSeasonal12.buttonCount, 12);
    assert.equal(realSeasonal12.markers.length, 12);
    assert.equal(new Set(realSeasonal12.markers.map(m => m.canonicalKey)).size, 12);

    const realManualIds12 = RealCatalog.GENERAL_FALLBACK_MARKERS.slice(0, 12);
    const realManual12 = Engine.resolveQuickMarkers({
      mode: 'manual',
      buttonCount: 12,
      manualIds: realManualIds12,
      nowMs
    });
    assert.equal(realManual12.buttonCount, 12);
    assert.equal(realManual12.markers.length, 12);
    assert.equal(new Set(realManual12.markers.map(m => m.canonicalKey)).size, 12);
    assert.deepEqual(realManual12.markers.map(m => m.id), realManualIds12);
  });
}

// ---------------------------------------------------------------------------
// 7. GPS Fix Evaluation & Location Trustworthiness Contamination Guards
// ---------------------------------------------------------------------------
test('evaluateQuickMarkerGpsFix: 45 mph driving movement tiers (2s ok, 5s cached_recent, 15s/45s/5m rejected)', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const baseFix = {
    latitude: 38.374,
    longitude: -87.768,
    accuracyMeters: 12,
    altitude: 135,
    heading: 90,
    speed: 20.1 // ~45 mph
  };

  // 2s old -> ~40.2m disp + 12m acc = 52.2m uncertainty -> ok
  const ok2s = Engine.evaluateQuickMarkerGpsFix(
    Object.assign({}, baseFix, { timestamp: nowMs - 2000 }),
    nowMs,
    { activeOuting: true }
  );
  assert.equal(ok2s.hasCoords, true);
  assert.equal(ok2s.latitude, 38.374);
  assert.equal(ok2s.longitude, -87.768);
  assert.equal(ok2s.gpsStatus, 'ok');
  assert.equal(ok2s.gpsError, null);
  assert.equal(ok2s.gpsProvenance.source, 'active_outing_tracker');
  assert.equal(ok2s.gpsProvenance.quality, 'current');
  assert.equal(ok2s.gpsProvenance.isCached, false);
  assert.equal(ok2s.gpsProvenance.isStale, false);
  assert.equal(ok2s.gpsProvenance.speedSource, 'reported');
  assert.equal(ok2s.gpsProvenance.reportedSpeedMps, 20.1);
  assert.equal(ok2s.gpsProvenance.estimatedDisplacementMeters, 40.2);
  assert.equal(ok2s.gpsProvenance.effectiveUncertaintyMeters, 52.2);

  // 5s old -> ~100.5m disp + 12m acc = 112.5m uncertainty -> cached_recent (driving)
  const cached5s = Engine.evaluateQuickMarkerGpsFix(
    Object.assign({}, baseFix, { timestamp: nowMs - 5000 }),
    nowMs
  );
  assert.equal(cached5s.hasCoords, true);
  assert.equal(cached5s.gpsStatus, 'cached_recent');
  assert.equal(cached5s.gpsProvenance.source, 'cached_tracker_fix');
  assert.equal(cached5s.gpsProvenance.quality, 'recent_cached');
  assert.equal(cached5s.gpsProvenance.movementRegime, 'driving');
  assert.equal(cached5s.gpsProvenance.isCached, true);
  assert.equal(cached5s.gpsProvenance.isStale, false);
  assert.equal(cached5s.gpsProvenance.estimatedDisplacementMeters, 100.5);

  // 15s, 45s, 5-min old -> rejected without leaking coords
  for (const ageMs of [15000, 45000, 5 * MS_MIN]) {
    const rej = Engine.evaluateQuickMarkerGpsFix(
      Object.assign({}, baseFix, { timestamp: nowMs - ageMs }),
      nowMs
    );
    assert.equal(rej.hasCoords, false, `Driving age ${ageMs}ms must reject`);
    assert.equal(rej.latitude, null);
    assert.equal(rej.longitude, null);
    assert.equal(rej.accuracyMeters, null);
    assert.equal(rej.gpsStatus, 'unavailable');
    assert.equal(rej.gpsProvenance.source, 'rejected_stale_or_low_quality');
    assert.equal(rej.gpsProvenance.quality, 'unavailable');
    assert.equal(rej.gpsProvenance.isCached, false);
    assert.equal(rej.gpsProvenance.isStale, true);
    assert.equal(rej.gpsProvenance.reason, 'driving_displacement_exceeded');
  }
});

test('evaluateQuickMarkerGpsFix: stationary and walking regimes', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);

  // Stationary (0 m/s): 10s -> ok, 45s -> cached_recent, 90s -> rejected
  const statBase = { latitude: 38.374, longitude: -87.768, accuracyMeters: 15, speed: 0 };
  const stat10 = Engine.evaluateQuickMarkerGpsFix(Object.assign({}, statBase, { timestamp: nowMs - 10000 }), nowMs);
  assert.equal(stat10.gpsStatus, 'ok');
  assert.equal(stat10.gpsProvenance.source, 'recent_fix');

  const stat45 = Engine.evaluateQuickMarkerGpsFix(Object.assign({}, statBase, { timestamp: nowMs - 45000 }), nowMs);
  assert.equal(stat45.hasCoords, true);
  assert.equal(stat45.gpsStatus, 'cached_recent');
  assert.equal(stat45.gpsProvenance.movementRegime, 'stationary');

  const stat90 = Engine.evaluateQuickMarkerGpsFix(Object.assign({}, statBase, { timestamp: nowMs - 90000 }), nowMs);
  assert.equal(stat90.hasCoords, false);
  assert.equal(stat90.latitude, null);
  assert.equal(stat90.gpsStatus, 'unavailable');
  assert.equal(stat90.gpsProvenance.isStale, true);

  // Walking (1.5 m/s): 25s (37.5m) -> cached_recent, 40s -> rejected
  const walkBase = { latitude: 38.374, longitude: -87.768, accuracyMeters: 15, speed: 1.5 };
  const walk25 = Engine.evaluateQuickMarkerGpsFix(Object.assign({}, walkBase, { timestamp: nowMs - 25000 }), nowMs);
  assert.equal(walk25.hasCoords, true);
  assert.equal(walk25.gpsStatus, 'cached_recent');
  assert.equal(walk25.gpsProvenance.movementRegime, 'walking');
  assert.equal(walk25.gpsProvenance.estimatedDisplacementMeters, 37.5);

  const walk40 = Engine.evaluateQuickMarkerGpsFix(Object.assign({}, walkBase, { timestamp: nowMs - 40000 }), nowMs);
  assert.equal(walk40.hasCoords, false);
  assert.equal(walk40.latitude, null);
  assert.equal(walk40.gpsStatus, 'unavailable');
  assert.equal(walk40.gpsProvenance.isStale, true);
});

test('evaluateQuickMarkerGpsFix: track-derived speed from previousFix, unknown speed, low accuracy, and unsupported/missing fix', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);

  // Track-derived stationary/slow speed from previousFix when fix.speed is null
  // Same coordinates 10s apart -> 0 m/s derived -> allows 45s cached_recent
  const prevSame = { latitude: 38.374, longitude: -87.768, timestamp: nowMs - 55000 };
  const fix45s = { latitude: 38.374, longitude: -87.768, accuracyMeters: 15, speed: null, timestamp: nowMs - 45000 };
  const derivedStat = Engine.evaluateQuickMarkerGpsFix(fix45s, nowMs, { previousFix: prevSame });
  assert.equal(derivedStat.hasCoords, true);
  assert.equal(derivedStat.gpsStatus, 'cached_recent');
  assert.equal(derivedStat.gpsProvenance.speedSource, 'track_derived');
  assert.equal(derivedStat.gpsProvenance.reportedSpeedMps, null);
  assert.equal(derivedStat.gpsProvenance.movementRegime, 'stationary');

  // Track-derived driving speed (~22.2 m/s over 10s = ~222m ~ 0.002 deg lat)
  const prevDrive = { latitude: 38.372, longitude: -87.768, timestamp: nowMs - 25000 };
  const fixDrive = { latitude: 38.374, longitude: -87.768, accuracyMeters: 10, speed: null, timestamp: nowMs - 15000 };
  const derivedDrive = Engine.evaluateQuickMarkerGpsFix(fixDrive, nowMs, { previousFix: prevDrive });
  assert.equal(derivedDrive.hasCoords, false);
  assert.equal(derivedDrive.gpsProvenance.speedSource, 'track_derived');
  assert.equal(derivedDrive.gpsProvenance.isStale, true);
  assert.equal(derivedDrive.gpsProvenance.reason, 'driving_displacement_exceeded');

  // Unknown speed (speed: null, no previousFix): 10s (112m) -> cached_recent, 20s (224m) -> rejected, 5m -> rejected
  const unk10 = Engine.evaluateQuickMarkerGpsFix(
    { latitude: 38.374, longitude: -87.768, accuracyMeters: 15, speed: null, timestamp: nowMs - 10000 },
    nowMs
  );
  assert.equal(unk10.hasCoords, true);
  assert.equal(unk10.gpsStatus, 'cached_recent');
  assert.equal(unk10.gpsProvenance.speedSource, 'unknown');
  assert.equal(unk10.gpsProvenance.movementRegime, 'unknown_movement');
  assert.equal(unk10.gpsProvenance.estimatedDisplacementMeters, 112);

  for (const ageMs of [20000, 5 * MS_MIN]) {
    const unkRej = Engine.evaluateQuickMarkerGpsFix(
      { latitude: 38.374, longitude: -87.768, accuracyMeters: 15, speed: null, timestamp: nowMs - ageMs },
      nowMs
    );
    assert.equal(unkRej.hasCoords, false);
    assert.equal(unkRej.latitude, null);
    assert.equal(unkRej.gpsStatus, 'unavailable');
    assert.equal(unkRej.gpsProvenance.isStale, true);
  }

  // Low accuracy (150m and 300m) -> rejected
  for (const acc of [150, 300]) {
    const lowAcc = Engine.evaluateQuickMarkerGpsFix(
      { latitude: 38.374, longitude: -87.768, accuracyMeters: acc, speed: 0, timestamp: nowMs - 1000 },
      nowMs
    );
    assert.equal(lowAcc.hasCoords, false);
    assert.equal(lowAcc.latitude, null);
    assert.equal(lowAcc.gpsStatus, 'unavailable');
    assert.equal(lowAcc.gpsProvenance.isStale, true);
    assert.equal(lowAcc.gpsProvenance.reason, 'accuracy_too_low');
  }

  // Missing / out-of-range / unsupported fix
  const missing = Engine.evaluateQuickMarkerGpsFix(null, nowMs);
  assert.equal(missing.hasCoords, false);
  assert.equal(missing.gpsStatus, 'unavailable');
  assert.equal(missing.gpsProvenance.isStale, false);
  assert.equal(missing.gpsProvenance.reason, 'no_fix_available');

  const unsupported = Engine.evaluateQuickMarkerGpsFix({ latitude: 95, longitude: 0 }, nowMs, { geoSupported: false });
  assert.equal(unsupported.hasCoords, false);
  assert.equal(unsupported.gpsStatus, 'unsupported');
  assert.equal(unsupported.gpsProvenance.reason, 'geolocation_unsupported');
});

test('hasTrustworthyLocation and contamination guards prevent stale/low-accuracy coords from poisoning area inference or matching', () => {
  const nowMs = localTimestamp(2026, 12, 20, 12, 0);
  const gibson = TEST_AREAS[0];
  const contextMaps = {
    outingsById: new Map([
      ['out_kw', { localOutingId: 'out_kw', name: 'Gibson Dike Walk' }],
      ['out_area', { localOutingId: 'out_area', areaId: 'gibson_lake', name: 'Other' }]
    ]),
    tripsById: {
      trip_kw: { tripLocalId: 'trip_kw', title: 'Lake Survey' }
    }
  };

  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsStatus: 'ok', accuracyMeters: 20 }), true);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsStatus: 'cached_recent', accuracyMeters: 80 }), true);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsStatus: 'cached_stale' }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsStatus: 'unavailable' }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsStatus: 'error' }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsStatus: 'unsupported' }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsProvenance: { isStale: true } }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsProvenance: { quality: 'unavailable' } }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, gpsProvenance: { quality: 'low' } }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: 38.374, longitude: -87.768, accuracyMeters: 300 }), false);
  assert.equal(Engine.hasTrustworthyLocation({ latitude: null, longitude: -87.768 }), false);

  // matchObservationToArea ignores untrustworthy GPS coordinates
  assert.equal(Engine.matchObservationToArea({ latitude: 38.374, longitude: -87.768, gpsStatus: 'cached_stale' }, gibson, contextMaps), false);
  assert.equal(Engine.matchObservationToArea({ latitude: 38.374, longitude: -87.768, gpsProvenance: { isStale: true } }, gibson, contextMaps), false);
  assert.equal(Engine.matchObservationToArea({ latitude: 38.374, longitude: -87.768, accuracyMeters: 300 }, gibson, contextMaps), false);

  // Explicit area IDs and keyword fallback still match when coords are untrustworthy
  assert.equal(Engine.matchObservationToArea({ quickMarkerAreaId: 'gibson_lake', latitude: 38.374, longitude: -87.768, gpsStatus: 'cached_stale' }, gibson, contextMaps), true);
  assert.equal(Engine.matchObservationToArea({ outingLocalId: 'out_area', gpsStatus: 'unavailable' }, gibson, contextMaps), true);
  assert.equal(Engine.matchObservationToArea({ outingLocalId: 'out_kw', latitude: 40.0, longitude: -85.0, gpsStatus: 'cached_stale' }, gibson, contextMaps), true);
  assert.equal(Engine.matchObservationToArea({ tripLocalId: 'trip_kw', latitude: 40.0, longitude: -85.0, accuracyMeters: 300 }, gibson, contextMaps), true);

  // resolveEffectiveArea skips untrustworthy recentObservations for recent_history_inferred
  const contaminatedArea = Engine.resolveEffectiveArea({
    areas: TEST_AREAS,
    selectedAreaId: 'auto',
    currentFix: null,
    recentObservations: [
      { localId: 'stale_patoka', startedAt: nowMs - 5 * MS_MIN, latitude: 38.366, longitude: -87.350, gpsStatus: 'cached_stale' },
      { localId: 'prov_stale', startedAt: nowMs - 10 * MS_MIN, latitude: 38.366, longitude: -87.350, gpsProvenance: { isStale: true } },
      { localId: 'low_acc', startedAt: nowMs - 15 * MS_MIN, latitude: 38.366, longitude: -87.350, accuracyMeters: 300 },
      { localId: 'good_gibson', startedAt: nowMs - 60 * MS_MIN, latitude: 38.374, longitude: -87.768, gpsStatus: 'ok', accuracyMeters: 20 }
    ],
    nowMs
  });
  assert.equal(contaminatedArea.id, 'gibson_lake');
  assert.equal(contaminatedArea.resolutionSource, 'recent_history_inferred');

  const allBadArea = Engine.resolveEffectiveArea({
    areas: TEST_AREAS,
    selectedAreaId: 'auto',
    currentFix: null,
    recentObservations: [
      { localId: 'stale_only', startedAt: nowMs - 5 * MS_MIN, latitude: 38.374, longitude: -87.768, gpsStatus: 'cached_stale' }
    ],
    nowMs
  });
  assert.equal(allBadArea.id, 'general');
  assert.equal(allBadArea.resolutionSource, 'general_fallback');
});

console.log(`PASS: ${passed} WFR Quick Markers engine test suites passed.${fs.existsSync(catalogPath) ? ' (Including real catalog integration)' : ' (Catalog file not yet present; unit suites ran with test catalog)'}`);
