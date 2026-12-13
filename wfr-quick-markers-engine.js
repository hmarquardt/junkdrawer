(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var defaultCatalog = null;
    try {
      defaultCatalog = require('./wfr-quick-markers-catalog.js');
    } catch (err) {
      if (!err || err.code !== 'MODULE_NOT_FOUND') throw err;
    }
    module.exports = factory(defaultCatalog);
  } else {
    root.WFRQuickMarkersEngine = factory(root.WFRQuickMarkersCatalog);
  }
})(typeof self !== 'undefined' ? self : globalThis, function (Catalog) {
  'use strict';

  var MODULE_VERSION = '2026.12.13.3';

  var MS_PER_MINUTE = 60000;
  var MS_PER_HOUR = 3600000;
  var MS_PER_DAY = 86400000;
  var EARTH_RADIUS_MILES = 3958.7613;
  var NON_LEAP_MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  /**
   * Default ranking weights for adaptive wildlife quick-marker scoring.
   */
  var DEFAULT_RANKING_WEIGHTS = Object.freeze({
    outingWeight: 4.0,
    dayWeight: 2.5,
    encounterWeight: 1.5,
    recencyWeight: 2.0,
    recencyHalfLifeFraction: 0.35,
    minHalfLifeDays: 3,
    geoRelevanceMultiplier: 1.25,
    encounterWindowMinutes: 10,
    encounterDistanceMiles: 0.25
  });

  /**
   * Movement-aware GPS fix validity rules and uncertainty limits for quick markers.
   */
  var GPS_VALIDITY_RULES = Object.freeze({
    FRESH_MAX_AGE_MS: 15000,
    FRESH_MAX_ACCURACY_METERS: 60,
    FRESH_MAX_DISPLACEMENT_METERS: 50,
    FRESH_MAX_UNCERTAINTY_METERS: 100,

    STATIONARY_SPEED_MPS: 1.0,
    STATIONARY_MAX_AGE_MS: 60000,
    STATIONARY_MAX_DISPLACEMENT_METERS: 60,

    WALKING_SPEED_MPS: 2.5,
    WALKING_MAX_AGE_MS: 30000,
    WALKING_MAX_DISPLACEMENT_METERS: 75,

    DRIVING_MAX_AGE_MS: 10000,
    DRIVING_MAX_DISPLACEMENT_METERS: 120,

    UNKNOWN_SPEED_ASSUMED_MPS: 11.2, // ~25 mph conservative road-cruising assumption
    UNKNOWN_SPEED_MAX_AGE_MS: 15000,
    UNKNOWN_SPEED_MAX_DISPLACEMENT_METERS: 150,

    MAX_ACCEPTABLE_ACCURACY_METERS: 100,
    MAX_ACCEPTABLE_UNCERTAINTY_METERS: 200,
    TRUSTWORTHY_OBS_MAX_ACCURACY_METERS: 250
  });

  var METERS_PER_MILE = 1609.344;

  function resolveNowMs(nowMs) {
    if (nowMs === undefined || nowMs === null) return Date.now();
    var num = Number(nowMs);
    return Number.isFinite(num) ? num : Date.now();
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function asciiCompare(a, b) {
    var sa = String(a || '');
    var sb = String(b || '');
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }

  function isFiniteCoord(val) {
    if (val === null || val === undefined || val === '') return false;
    if (typeof val === 'string' && val.trim() === '') return false;
    var num = Number(val);
    return Number.isFinite(num);
  }

  function isValidLatLon(lat, lon) {
    if (!isFiniteCoord(lat) || !isFiniteCoord(lon)) return false;
    var nLat = Number(lat);
    var nLon = Number(lon);
    return nLat >= -90 && nLat <= 90 && nLon >= -180 && nLon <= 180;
  }

  function toFiniteNumberOrNull(val) {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string' && val.trim() === '') return null;
    var num = Number(val);
    return Number.isFinite(num) ? num : null;
  }

  function lookupInMap(mapOrObj, key) {
    if (!mapOrObj || key === null || key === undefined || key === '') return null;
    if (typeof mapOrObj.get === 'function') {
      return mapOrObj.get(key) || null;
    }
    if (Object.prototype.hasOwnProperty.call(mapOrObj, key)) {
      return mapOrObj[key] || null;
    }
    return null;
  }

  function clampButtonCount(buttonCount) {
    if (buttonCount === undefined || buttonCount === null || buttonCount === '') return 6;
    var num = Number(buttonCount);
    if (!Number.isFinite(num)) return 6;
    var rounded = Math.round(num);
    if (rounded < 1) return 1;
    if (rounded > 12) return 12;
    return rounded;
  }

  function getCatalog(options) {
    if (options && options.catalog) return options.catalog;
    return Catalog || {};
  }

  /**
   * Format an epoch timestamp as local calendar 'MM-DD'.
   * @param {number} [nowMs=Date.now()]
   * @returns {string}
   */
  function formatLocalMonthDay(nowMs) {
    var d = new Date(resolveNowMs(nowMs));
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /**
   * Format an epoch timestamp as local calendar 'YYYY-MM-DD'.
   * @param {number} [nowMs=Date.now()]
   * @returns {string}
   */
  function formatLocalDateKey(nowMs) {
    var d = new Date(resolveNowMs(nowMs));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function isValidMonthDay(str) {
    return typeof str === 'string' && /^\d{2}-\d{2}$/.test(str);
  }

  /**
   * Check whether 'MM-DD' falls within inclusive [startMD, endMD], supporting
   * cross-year ranges and leap day '02-29'.
   * @param {string} monthDay
   * @param {string} startMD
   * @param {string} endMD
   * @returns {boolean}
   */
  function isMonthDayInRange(monthDay, startMD, endMD) {
    if (!monthDay || !startMD || !endMD) return false;
    var md = String(monthDay).trim();
    var s = String(startMD).trim();
    var e = String(endMD).trim();
    if (!isValidMonthDay(md) || !isValidMonthDay(s) || !isValidMonthDay(e)) {
      return false;
    }

    if (md === '02-29') {
      if (s === '02-29' || e === '02-29') return true;
      if (e === '02-28') return true;
      if (s === '03-01' && e < s && e >= '02-28') return true;
    }

    if (s <= e) {
      return md >= s && md <= e;
    }
    return md >= s || md <= e;
  }

  function monthDayToNonLeapDoy(md) {
    if (!isValidMonthDay(md)) return NaN;
    var parts = md.split('-');
    var month = parseInt(parts[0], 10);
    var day = parseInt(parts[1], 10);
    if (month < 1 || month > 12) return NaN;
    if (month === 2 && day === 29) day = 28;
    var maxDay = NON_LEAP_MONTH_DAYS[month - 1];
    if (day < 1 || day > maxDay) return NaN;
    var doy = day;
    for (var i = 0; i < month - 1; i++) {
      doy += NON_LEAP_MONTH_DAYS[i];
    }
    return doy;
  }

  /**
   * Compute inclusive day count of [startMD, endMD] on a 365-day non-leap calendar.
   * @param {string} startMD
   * @param {string} endMD
   * @returns {number}
   */
  function rangeSpanDays(startMD, endMD) {
    var s = String(startMD || '').trim();
    var e = String(endMD || '').trim();
    if (s === '02-29' && e === '02-28') return 365;
    var startDoy = monthDayToNonLeapDoy(s);
    var endDoy = monthDayToNonLeapDoy(e);
    if (!Number.isFinite(startDoy) || !Number.isFinite(endDoy)) return 365;
    if (startDoy <= endDoy) {
      return endDoy - startDoy + 1;
    }
    return (365 - startDoy + 1) + endDoy;
  }

  function getProfileStartMD(profile) {
    return (profile && (profile.startMonthDay || profile.startMD || profile.start)) || null;
  }

  function getProfileEndMD(profile) {
    return (profile && (profile.endMonthDay || profile.endMD || profile.end)) || null;
  }

  function isProfileActiveOn(profile, monthDay) {
    if (!profile) return false;
    var s = getProfileStartMD(profile);
    var e = getProfileEndMD(profile);
    if (!s && !e) return true;
    if (!s || !e) return false;
    return isMonthDayInRange(monthDay, s, e);
  }

  function compareProfiles(a, b) {
    var priDiff = Number(b.priority || 0) - Number(a.priority || 0);
    if (priDiff !== 0) return priDiff;

    var aStart = getProfileStartMD(a) || '01-01';
    var aEnd = getProfileEndMD(a) || '12-31';
    var bStart = getProfileStartMD(b) || '01-01';
    var bEnd = getProfileEndMD(b) || '12-31';
    var spanDiff = rangeSpanDays(aStart, aEnd) - rangeSpanDays(bStart, bEnd);
    if (spanDiff !== 0) return spanDiff;

    var fallbackDiff = (a.isFallback ? 1 : 0) - (b.isFallback ? 1 : 0);
    if (fallbackDiff !== 0) return fallbackDiff;

    return asciiCompare(a.id, b.id);
  }

  /**
   * Resolve the best matching seasonal profile for an area and local date.
   * @param {Object} params
   * @returns {{ profile: Object, matchReason: string }}
   */
  function resolveSeasonalProfile(params) {
    var opts = params || {};
    var catalog = getCatalog(opts);
    var profiles = Array.isArray(opts.profiles)
      ? opts.profiles
      : (catalog.DEFAULT_SEASONAL_PROFILES || catalog.SEASONAL_PROFILES || catalog.DEFAULT_PROFILES || catalog.PROFILES || []);
    var areaId = opts.areaId || 'general';
    var nowMs = resolveNowMs(opts.nowMs);
    var manualProfileId = opts.manualProfileId || null;
    var fallbackProfileId = opts.fallbackProfileId || null;

    if (manualProfileId) {
      for (var i = 0; i < profiles.length; i++) {
        if (profiles[i] && profiles[i].id === manualProfileId) {
          return { profile: Object.assign({}, profiles[i]), matchReason: 'manual_override' };
        }
      }
    }

    var monthDay = formatLocalMonthDay(nowMs);
    var active = [];
    for (var j = 0; j < profiles.length; j++) {
      if (isProfileActiveOn(profiles[j], monthDay)) {
        active.push(profiles[j]);
      }
    }

    if (areaId && areaId !== 'general') {
      var areaMatches = active.filter(function (p) {
        return p.areaId === areaId;
      });
      if (areaMatches.length > 0) {
        areaMatches.sort(compareProfiles);
        return { profile: Object.assign({}, areaMatches[0]), matchReason: 'area_seasonal' };
      }
    }

    var generalMatches = active.filter(function (p) {
      return p.areaId === 'general' || p.isFallback === true;
    });
    if (generalMatches.length > 0) {
      generalMatches.sort(compareProfiles);
      return { profile: Object.assign({}, generalMatches[0]), matchReason: 'general_seasonal' };
    }

    if (fallbackProfileId) {
      for (var k = 0; k < profiles.length; k++) {
        if (profiles[k] && profiles[k].id === fallbackProfileId) {
          return { profile: Object.assign({}, profiles[k]), matchReason: 'fallback_profile' };
        }
      }
    }

    if (profiles.length > 0 && profiles[0]) {
      return { profile: Object.assign({}, profiles[0]), matchReason: 'first_profile' };
    }

    return {
      profile: {
        id: 'synthetic_general',
        name: 'General Wildlife',
        areaId: 'general',
        markers: Array.isArray(catalog.GENERAL_FALLBACK_MARKERS)
          ? catalog.GENERAL_FALLBACK_MARKERS.slice()
          : []
      },
      matchReason: 'synthetic_general'
    };
  }

  /**
   * Compute great-circle distance in statute miles using the Haversine formula.
   * @param {number} lat1
   * @param {number} lon1
   * @param {number} lat2
   * @param {number} lon2
   * @returns {number}
   */
  function haversineMiles(lat1, lon1, lat2, lon2) {
    if (!isFiniteCoord(lat1) || !isFiniteCoord(lon1) || !isFiniteCoord(lat2) || !isFiniteCoord(lon2)) {
      return NaN;
    }
    var toRad = Math.PI / 180;
    var rLat1 = Number(lat1) * toRad;
    var rLon1 = Number(lon1) * toRad;
    var rLat2 = Number(lat2) * toRad;
    var rLon2 = Number(lon2) * toRad;
    var dLat = rLat2 - rLat1;
    var dLon = rLon2 - rLon1;
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    return EARTH_RADIUS_MILES * c;
  }

  /**
   * Evaluate whether a GPS fix is current, acceptably recent, or too stale/uncertain
   * for quick-marker location capture, taking movement speed and accuracy into account.
   * Rejected fixes never leak stale coordinates.
   * @param {Object|null} fix
   * @param {number} [nowMs=Date.now()]
   * @param {Object} [options]
   * @returns {Object}
   */
  function evaluateQuickMarkerGpsFix(fix, nowMs, options) {
    var opts = options || {};
    var geoSupported = opts.geoSupported !== false;
    var activeOuting = Boolean(opts.activeOuting);
    var previousFix = opts.previousFix || null;
    var resolvedNowMs = resolveNowMs(nowMs);

    if (!fix || !isValidLatLon(fix.latitude, fix.longitude)) {
      return {
        hasCoords: false,
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        altitude: null,
        heading: null,
        speed: null,
        gpsStatus: geoSupported ? 'unavailable' : 'unsupported',
        gpsError: geoSupported ? 'No GPS fix available at tap' : 'Geolocation unsupported',
        gpsProvenance: {
          source: geoSupported ? 'unavailable' : 'unsupported',
          quality: 'unavailable',
          isCached: false,
          isStale: false,
          fixTimestamp: null,
          ageMs: null,
          accuracyMeters: null,
          reportedSpeedMps: null,
          speedSource: 'unknown',
          estimatedDisplacementMeters: null,
          effectiveUncertaintyMeters: null,
          reason: geoSupported ? 'no_fix_available' : 'geolocation_unsupported'
        }
      };
    }

    var lat = Number(fix.latitude);
    var lon = Number(fix.longitude);
    var altitude = toFiniteNumberOrNull(fix.altitude);
    var heading = toFiniteNumberOrNull(fix.heading);
    var fixTs = Number(fix.timestamp) || resolvedNowMs;
    var ageMs = Math.max(0, resolvedNowMs - fixTs);
    var rawAcc = toFiniteNumberOrNull(fix.accuracyMeters);
    var acc = rawAcc !== null ? Math.max(0, rawAcc) : null;

    var reportedSpeedMps = null;
    var effectiveSpeedMps = GPS_VALIDITY_RULES.UNKNOWN_SPEED_ASSUMED_MPS;
    var speedSource = 'unknown';

    var rawSpeed = toFiniteNumberOrNull(fix.speed);
    if (rawSpeed !== null && rawSpeed >= 0) {
      reportedSpeedMps = rawSpeed;
      effectiveSpeedMps = rawSpeed;
      speedSource = 'reported';
    } else if (previousFix && isValidLatLon(previousFix.latitude, previousFix.longitude)) {
      var prevTs = toFiniteNumberOrNull(previousFix.timestamp);
      if (prevTs !== null) {
        var dtMs = fixTs - prevTs;
        if (dtMs >= 1000 && dtMs <= 60000) {
          var distMeters = haversineMiles(previousFix.latitude, previousFix.longitude, lat, lon) * METERS_PER_MILE;
          if (Number.isFinite(distMeters)) {
            reportedSpeedMps = null;
            effectiveSpeedMps = distMeters / (dtMs / 1000);
            speedSource = 'track_derived';
          }
        }
      }
    }

    var estimatedDisplacementMeters = Math.round((ageMs / 1000) * effectiveSpeedMps * 100) / 100;
    var effectiveUncertaintyMeters = Math.round(((acc !== null ? acc : 0) + estimatedDisplacementMeters) * 100) / 100;

    if (
      ageMs <= GPS_VALIDITY_RULES.FRESH_MAX_AGE_MS &&
      (acc === null || acc <= GPS_VALIDITY_RULES.FRESH_MAX_ACCURACY_METERS) &&
      estimatedDisplacementMeters <= GPS_VALIDITY_RULES.FRESH_MAX_DISPLACEMENT_METERS &&
      effectiveUncertaintyMeters <= GPS_VALIDITY_RULES.FRESH_MAX_UNCERTAINTY_METERS
    ) {
      return {
        hasCoords: true,
        latitude: lat,
        longitude: lon,
        accuracyMeters: acc,
        altitude: altitude,
        heading: heading,
        speed: reportedSpeedMps,
        gpsStatus: 'ok',
        gpsError: null,
        gpsProvenance: {
          source: activeOuting ? 'active_outing_tracker' : 'recent_fix',
          quality: 'current',
          isCached: false,
          isStale: false,
          fixTimestamp: fixTs,
          ageMs: ageMs,
          accuracyMeters: acc,
          reportedSpeedMps: reportedSpeedMps,
          speedSource: speedSource,
          estimatedDisplacementMeters: estimatedDisplacementMeters,
          effectiveUncertaintyMeters: effectiveUncertaintyMeters
        }
      };
    }

    var maxAge;
    var maxDisp;
    var regime;
    if (speedSource !== 'unknown' && effectiveSpeedMps <= GPS_VALIDITY_RULES.STATIONARY_SPEED_MPS) {
      maxAge = GPS_VALIDITY_RULES.STATIONARY_MAX_AGE_MS;
      maxDisp = GPS_VALIDITY_RULES.STATIONARY_MAX_DISPLACEMENT_METERS;
      regime = 'stationary';
    } else if (speedSource !== 'unknown' && effectiveSpeedMps <= GPS_VALIDITY_RULES.WALKING_SPEED_MPS) {
      maxAge = GPS_VALIDITY_RULES.WALKING_MAX_AGE_MS;
      maxDisp = GPS_VALIDITY_RULES.WALKING_MAX_DISPLACEMENT_METERS;
      regime = 'walking';
    } else if (speedSource !== 'unknown') {
      maxAge = GPS_VALIDITY_RULES.DRIVING_MAX_AGE_MS;
      maxDisp = GPS_VALIDITY_RULES.DRIVING_MAX_DISPLACEMENT_METERS;
      regime = 'driving';
    } else {
      maxAge = GPS_VALIDITY_RULES.UNKNOWN_SPEED_MAX_AGE_MS;
      maxDisp = GPS_VALIDITY_RULES.UNKNOWN_SPEED_MAX_DISPLACEMENT_METERS;
      regime = 'unknown_movement';
    }

    if (
      (acc === null || acc <= GPS_VALIDITY_RULES.MAX_ACCEPTABLE_ACCURACY_METERS) &&
      effectiveUncertaintyMeters <= GPS_VALIDITY_RULES.MAX_ACCEPTABLE_UNCERTAINTY_METERS &&
      ageMs <= maxAge &&
      estimatedDisplacementMeters <= maxDisp
    ) {
      return {
        hasCoords: true,
        latitude: lat,
        longitude: lon,
        accuracyMeters: acc,
        altitude: altitude,
        heading: heading,
        speed: reportedSpeedMps,
        gpsStatus: 'cached_recent',
        gpsError: null,
        gpsProvenance: {
          source: 'cached_tracker_fix',
          quality: 'recent_cached',
          movementRegime: regime,
          isCached: true,
          isStale: false,
          fixTimestamp: fixTs,
          ageMs: ageMs,
          accuracyMeters: acc,
          reportedSpeedMps: reportedSpeedMps,
          speedSource: speedSource,
          estimatedDisplacementMeters: estimatedDisplacementMeters,
          effectiveUncertaintyMeters: effectiveUncertaintyMeters
        }
      };
    }

    var reason;
    if (acc !== null && acc > GPS_VALIDITY_RULES.MAX_ACCEPTABLE_ACCURACY_METERS) {
      reason = 'accuracy_too_low';
    } else if (regime === 'driving' && estimatedDisplacementMeters > maxDisp) {
      reason = 'driving_displacement_exceeded';
    } else if (ageMs > maxAge) {
      reason = 'fix_stale_for_movement';
    } else if (estimatedDisplacementMeters > maxDisp) {
      reason = 'displacement_exceeded_for_movement';
    } else if (effectiveUncertaintyMeters > GPS_VALIDITY_RULES.MAX_ACCEPTABLE_UNCERTAINTY_METERS) {
      reason = 'uncertainty_too_high';
    } else {
      reason = 'fix_stale_for_movement';
    }

    return {
      hasCoords: false,
      latitude: null,
      longitude: null,
      accuracyMeters: null,
      altitude: null,
      heading: null,
      speed: null,
      gpsStatus: geoSupported ? 'unavailable' : 'unsupported',
      gpsError: 'GPS fix too stale or uncertain for reliable location',
      gpsProvenance: {
        source: 'rejected_stale_or_low_quality',
        quality: 'unavailable',
        isCached: false,
        isStale: true,
        fixTimestamp: fixTs,
        ageMs: ageMs,
        accuracyMeters: acc,
        reportedSpeedMps: reportedSpeedMps,
        speedSource: speedSource,
        estimatedDisplacementMeters: estimatedDisplacementMeters,
        effectiveUncertaintyMeters: effectiveUncertaintyMeters,
        reason: reason
      }
    };
  }

  /**
   * Determine whether an observation carries trustworthy coordinates for geographic
   * inference and area matching (rejects cached_stale, unavailable, or low-accuracy coords).
   * @param {Object|null} obs
   * @returns {boolean}
   */
  function hasTrustworthyLocation(obs) {
    if (!obs || !isValidLatLon(obs.latitude, obs.longitude)) return false;
    var status = obs.gpsStatus;
    if (
      status === 'cached_stale' ||
      status === 'unavailable' ||
      status === 'error' ||
      status === 'unsupported'
    ) {
      return false;
    }
    var prov = obs.gpsProvenance;
    if (
      prov &&
      (prov.isStale === true || prov.quality === 'unavailable' || prov.quality === 'low')
    ) {
      return false;
    }
    var acc = toFiniteNumberOrNull(obs.accuracyMeters);
    if (acc !== null && acc > GPS_VALIDITY_RULES.TRUSTWORTHY_OBS_MAX_ACCURACY_METERS) {
      return false;
    }
    return true;
  }

  function findMatchingAreaByCoords(areas, lat, lon) {
    if (!isFiniteCoord(lat) || !isFiniteCoord(lon) || !Array.isArray(areas)) return null;
    var matches = [];
    for (var i = 0; i < areas.length; i++) {
      var area = areas[i];
      if (!area || area.id === 'general') continue;
      if (!isFiniteCoord(area.lat) || !isFiniteCoord(area.lon)) continue;
      var radius = Number(area.radiusMiles);
      if (!Number.isFinite(radius) || radius <= 0) continue;
      var dist = haversineMiles(lat, lon, area.lat, area.lon);
      if (Number.isFinite(dist) && dist <= radius) {
        matches.push({ area: area, dist: dist });
      }
    }
    if (matches.length === 0) return null;
    matches.sort(function (a, b) {
      if (a.dist !== b.dist) return a.dist - b.dist;
      return asciiCompare(a.area.id, b.area.id);
    });
    return matches[0];
  }

  function parseObservationTimestamp(obs) {
    if (!obs) return NaN;
    var raw = obs.startedAt !== undefined && obs.startedAt !== null && obs.startedAt !== ''
      ? obs.startedAt
      : obs.createdAt !== undefined && obs.createdAt !== null && obs.createdAt !== ''
        ? obs.createdAt
        : obs.timestamp;
    if (raw === undefined || raw === null || raw === '') return NaN;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    var num = Number(raw);
    if (Number.isFinite(num)) return num;
    var parsed = Date.parse(String(raw));
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function isDeletedObservation(obs) {
    if (!obs) return true;
    return obs.deleted === true || (obs.deletedAt !== undefined && obs.deletedAt !== null && obs.deletedAt !== '');
  }

  /**
   * Resolve the effective area from user selection, live GPS, recent observation
   * history (6h), or the general fallback.
   * @param {Object} params
   * @returns {Object}
   */
  function resolveEffectiveArea(params) {
    var opts = params || {};
    var catalog = getCatalog(opts);
    var areas = Array.isArray(opts.areas)
      ? opts.areas
      : (catalog.AREAS || catalog.DEFAULT_AREAS || []);
    var selectedAreaId = opts.selectedAreaId || null;
    var currentFix = opts.currentFix || null;
    var recentObservations = Array.isArray(opts.recentObservations) ? opts.recentObservations : [];
    var nowMs = resolveNowMs(opts.nowMs);

    var generalArea = null;
    for (var i = 0; i < areas.length; i++) {
      if (areas[i] && areas[i].id === 'general') {
        generalArea = areas[i];
        break;
      }
    }
    if (!generalArea) {
      generalArea = { id: 'general', name: 'General', radiusMiles: null, keywords: [] };
    }

    if (selectedAreaId && selectedAreaId !== 'auto') {
      for (var j = 0; j < areas.length; j++) {
        if (areas[j] && areas[j].id === selectedAreaId) {
          return Object.assign({}, areas[j], { resolutionSource: 'user_selected' });
        }
      }
    }

    if (currentFix && isFiniteCoord(currentFix.latitude) && isFiniteCoord(currentFix.longitude)) {
      var gpsMatch = findMatchingAreaByCoords(areas, currentFix.latitude, currentFix.longitude);
      if (gpsMatch) {
        return Object.assign({}, gpsMatch.area, {
          resolutionSource: 'gps_inferred',
          distanceMiles: gpsMatch.dist
        });
      }
    }

    var recentCutoff = nowMs - 6 * MS_PER_HOUR;
    var maxTs = nowMs + MS_PER_MINUTE;
    var bestObs = null;
    var bestTs = -Infinity;
    for (var k = 0; k < recentObservations.length; k++) {
      var obs = recentObservations[k];
      if (isDeletedObservation(obs)) continue;
      if (!hasTrustworthyLocation(obs)) continue;
      var ts = parseObservationTimestamp(obs);
      if (!Number.isFinite(ts) || ts < recentCutoff || ts > maxTs) continue;
      if (ts > bestTs) {
        bestTs = ts;
        bestObs = obs;
      }
    }

    if (bestObs) {
      var histMatch = findMatchingAreaByCoords(areas, bestObs.latitude, bestObs.longitude);
      if (histMatch) {
        return Object.assign({}, histMatch.area, {
          resolutionSource: 'recent_history_inferred',
          distanceMiles: histMatch.dist
        });
      }
    }

    return Object.assign({}, generalArea, { resolutionSource: 'general_fallback' });
  }

  /**
   * Determine whether an observation belongs to the specified area.
   * @param {Object} obs
   * @param {Object} area
   * @param {Object} [contextMaps]
   * @returns {boolean}
   */
  function matchObservationToArea(obs, area, contextMaps) {
    if (!area || area.id === 'general') return true;
    if (!obs) return false;

    if (obs.quickMarkerAreaId && obs.quickMarkerAreaId === area.id) return true;

    var outingsById = contextMaps && contextMaps.outingsById;
    var tripsById = contextMaps && contextMaps.tripsById;
    var outing = lookupInMap(outingsById, obs.outingLocalId);
    if (outing && outing.areaId === area.id) return true;

    var tripKey = obs.tripLocalId || obs.backendTripId;
    var trip = lookupInMap(tripsById, tripKey);
    if (trip && trip.areaId === area.id) return true;

    var hasObsCoords = hasTrustworthyLocation(obs);
    if (hasObsCoords && isFiniteCoord(area.lat) && isFiniteCoord(area.lon)) {
      var radius = Number(area.radiusMiles);
      if (Number.isFinite(radius) && radius > 0) {
        var dist = haversineMiles(obs.latitude, obs.longitude, area.lat, area.lon);
        if (Number.isFinite(dist) && dist <= radius) return true;
      }
    }

    if (!hasObsCoords && Array.isArray(area.keywords) && area.keywords.length > 0) {
      var textParts = [];
      if (outing) {
        if (outing.name) textParts.push(String(outing.name));
        if (outing.title) textParts.push(String(outing.title));
      }
      if (obs.outingName) textParts.push(String(obs.outingName));
      if (trip) {
        if (trip.title) textParts.push(String(trip.title));
        if (trip.name) textParts.push(String(trip.name));
      }
      if (obs.tripTitle) textParts.push(String(obs.tripTitle));

      if (textParts.length > 0) {
        var haystack = textParts.join(' ').toLowerCase();
        for (var i = 0; i < area.keywords.length; i++) {
          var kw = String(area.keywords[i] || '').trim().toLowerCase();
          if (kw && haystack.indexOf(kw) !== -1) return true;
        }
      }
    }

    return false;
  }

  function detectSourceType(obs, isRemote) {
    if (obs && obs.observationSource) return String(obs.observationSource);
    if (obs && Array.isArray(obs.tags)) {
      if (obs.tags.indexOf('quick_marker') !== -1) return 'quick_marker';
      if (obs.tags.indexOf('photo_import') !== -1) return 'photo_import';
      if (obs.tags.indexOf('field_mark') !== -1) return 'field_mark';
    }
    if (obs && obs.audioBlobId) return 'voice';
    return isRemote ? 'remote' : 'record';
  }

  function normalizeIdentityFromCatalog(obs, customMarkers, catalog) {
    if (!catalog || typeof catalog.normalizeWildlifeIdentity !== 'function') {
      return null;
    }
    return catalog.normalizeWildlifeIdentity(obs, customMarkers);
  }

  /**
   * Filter, deduplicate local+remote observations, and normalize wildlife identities.
   * @param {Object} params
   * @returns {{ records: Array, remoteIncludedCount: number }}
   */
  function prepareAdaptiveObservations(params) {
    var opts = params || {};
    var catalog = getCatalog(opts);
    var localObservations = Array.isArray(opts.localObservations) ? opts.localObservations : [];
    var remoteObservations = Array.isArray(opts.remoteObservations) ? opts.remoteObservations : [];
    var lookbackDays = Number(opts.lookbackDays);
    if (!Number.isFinite(lookbackDays) || lookbackDays <= 0) lookbackDays = 30;
    var nowMs = resolveNowMs(opts.nowMs);
    var customMarkers = opts.customMarkers !== undefined && opts.customMarkers !== null ? opts.customMarkers : [];

    var minTs = nowMs - lookbackDays * MS_PER_DAY;
    var maxTs = nowMs + MS_PER_MINUTE;

    var seenLocalIds = new Set();
    var seenBackendIds = new Set();

    // Register all local IDs first so local records (including deleted ones) take precedence over remote.
    for (var i = 0; i < localObservations.length; i++) {
      var lObs = localObservations[i];
      if (!lObs) continue;
      if (lObs.localId) seenLocalIds.add(String(lObs.localId));
      var lBackend = lObs.backendObservationId || lObs.id;
      if (lBackend) seenBackendIds.add(String(lBackend));
    }

    var records = [];
    var emittedLocalIds = new Set();
    var emittedBackendIds = new Set();

    for (var j = 0; j < localObservations.length; j++) {
      var obs = localObservations[j];
      if (!obs || isDeletedObservation(obs)) continue;

      var localId = obs.localId ? String(obs.localId) : null;
      var backendId = (obs.backendObservationId || obs.id) ? String(obs.backendObservationId || obs.id) : null;
      if ((localId && emittedLocalIds.has(localId)) || (backendId && emittedBackendIds.has(backendId))) {
        continue;
      }
      if (localId) emittedLocalIds.add(localId);
      if (backendId) emittedBackendIds.add(backendId);

      var ts = parseObservationTimestamp(obs);
      if (!Number.isFinite(ts) || ts < minTs || ts > maxTs) continue;

      var identity = normalizeIdentityFromCatalog(obs, customMarkers, catalog);
      if (!identity || !identity.canonicalKey) continue;

      records.push({
        obs: obs,
        ts: ts,
        identity: identity,
        sourceType: detectSourceType(obs, false)
      });
    }

    var remoteIncludedCount = 0;
    var seenRemoteLocalIds = new Set();
    var seenRemoteBackendIds = new Set();

    for (var k = 0; k < remoteObservations.length; k++) {
      var rObs = remoteObservations[k];
      if (!rObs) continue;

      var rLocalId = rObs.localId ? String(rObs.localId) : null;
      var rBackendId = (rObs.backendObservationId || rObs.id) ? String(rObs.backendObservationId || rObs.id) : null;

      if ((rLocalId && seenLocalIds.has(rLocalId)) || (rBackendId && seenBackendIds.has(rBackendId))) {
        continue;
      }
      if ((rLocalId && seenRemoteLocalIds.has(rLocalId)) || (rBackendId && seenRemoteBackendIds.has(rBackendId))) {
        continue;
      }
      if (rLocalId) seenRemoteLocalIds.add(rLocalId);
      if (rBackendId) seenRemoteBackendIds.add(rBackendId);

      if (isDeletedObservation(rObs)) continue;

      var rTs = parseObservationTimestamp(rObs);
      if (!Number.isFinite(rTs) || rTs < minTs || rTs > maxTs) continue;

      var rIdentity = normalizeIdentityFromCatalog(rObs, customMarkers, catalog);
      if (!rIdentity || !rIdentity.canonicalKey) continue;

      records.push({
        obs: rObs,
        ts: rTs,
        identity: rIdentity,
        sourceType: detectSourceType(rObs, true)
      });
      remoteIncludedCount += 1;
    }

    return {
      records: records,
      remoteIncludedCount: remoteIncludedCount
    };
  }

  function getOutingKey(obs, ts) {
    if (obs) {
      if (obs.outingLocalId) return String(obs.outingLocalId);
      if (obs.tripLocalId) return String(obs.tripLocalId);
      if (obs.backendTripId) return String(obs.backendTripId);
    }
    return 'day:' + formatLocalDateKey(ts);
  }

  /**
   * Group prepared records by canonical wildlife identity into encounters and rank them.
   * @param {Object} params
   * @returns {Array<Object>}
   */
  function rankAdaptiveCandidates(params) {
    var opts = params || {};
    var records = Array.isArray(opts.records) ? opts.records : [];
    var area = opts.area || null;
    var lookbackDays = Number(opts.lookbackDays);
    if (!Number.isFinite(lookbackDays) || lookbackDays <= 0) lookbackDays = 30;
    var nowMs = resolveNowMs(opts.nowMs);
    var contextMaps = opts.contextMaps || null;
    var w = Object.assign({}, DEFAULT_RANKING_WEIGHTS, opts.weights || {});

    var windowMs = Number(w.encounterWindowMinutes) * MS_PER_MINUTE;
    var distMiles = Number(w.encounterDistanceMiles);
    var halfLifeDays = Math.max(Number(w.minHalfLifeDays), lookbackDays * Number(w.recencyHalfLifeFraction));

    var groups = new Map();
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      if (!rec || !rec.identity || !rec.identity.canonicalKey) continue;
      var key = rec.identity.canonicalKey;
      var list = groups.get(key);
      if (!list) {
        list = [];
        groups.set(key, list);
      }
      list.push(rec);
    }

    var hasSpecificArea = Boolean(area && area.id && area.id !== 'general');
    var candidates = [];

    groups.forEach(function (groupRecords, canonicalKey) {
      var sorted = groupRecords.slice().sort(function (a, b) {
        if (a.ts !== b.ts) return a.ts - b.ts;
        var aId = (a.obs && (a.obs.localId || a.obs.backendObservationId || a.obs.id)) || '';
        var bId = (b.obs && (b.obs.localId || b.obs.backendObservationId || b.obs.id)) || '';
        return asciiCompare(aId, bId);
      });

      var outingSet = new Set();
      var daySet = new Set();
      var localOutingSet = new Set();
      var localObsCount = 0;
      var encounterCount = 0;

      for (var idx = 0; idx < sorted.length; idx++) {
        var curr = sorted[idx];
        var currOuting = getOutingKey(curr.obs, curr.ts);
        outingSet.add(currOuting);
        daySet.add(formatLocalDateKey(curr.ts));

        if (hasSpecificArea && matchObservationToArea(curr.obs, area, contextMaps)) {
          localObsCount += 1;
          localOutingSet.add(currOuting);
        }

        if (idx === 0) {
          encounterCount = 1;
        } else {
          var prev = sorted[idx - 1];
          var prevOuting = getOutingKey(prev.obs, prev.ts);
          var timeExceeded = (curr.ts - prev.ts) > windowMs;
          var spatialSplit = false;
          if (
            !timeExceeded &&
            currOuting !== prevOuting &&
            isFiniteCoord(prev.obs && prev.obs.latitude) &&
            isFiniteCoord(prev.obs && prev.obs.longitude) &&
            isFiniteCoord(curr.obs && curr.obs.latitude) &&
            isFiniteCoord(curr.obs && curr.obs.longitude)
          ) {
            var d = haversineMiles(
              prev.obs.latitude,
              prev.obs.longitude,
              curr.obs.latitude,
              curr.obs.longitude
            );
            if (Number.isFinite(d) && d > distMiles) {
              spatialSplit = true;
            }
          }
          if (timeExceeded || spatialSplit) {
            encounterCount += 1;
          }
        }
      }

      var distinctOutings = outingSet.size;
      var distinctDays = daySet.size;
      var mostRecentTs = sorted[sorted.length - 1].ts;
      var isLocal = hasSpecificArea && localObsCount > 0;
      var ageDays = Math.max(0, (nowMs - mostRecentTs) / MS_PER_DAY);

      var baseScore =
        w.outingWeight * Math.log2(1 + distinctOutings) +
        w.dayWeight * Math.log2(1 + distinctDays) +
        w.encounterWeight * Math.log2(1 + encounterCount) +
        w.recencyWeight * Math.pow(0.5, ageDays / halfLifeDays);

      var score = Math.round(baseScore * (isLocal ? w.geoRelevanceMultiplier : 1.0) * 10000) / 10000;

      candidates.push({
        canonicalKey: canonicalKey,
        identity: sorted[sorted.length - 1].identity,
        observationCount: sorted.length,
        distinctOutings: distinctOutings,
        distinctDays: distinctDays,
        encounterCount: encounterCount,
        mostRecentTs: mostRecentTs,
        ageDays: ageDays,
        isLocal: isLocal,
        localOutings: localOutingSet.size,
        localObservationCount: localObsCount,
        baseScore: baseScore,
        score: score
      });
    });

    candidates.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.distinctOutings !== a.distinctOutings) return b.distinctOutings - a.distinctOutings;
      if (b.distinctDays !== a.distinctDays) return b.distinctDays - a.distinctDays;
      if (b.encounterCount !== a.encounterCount) return b.encounterCount - a.encounterCount;
      if (b.mostRecentTs !== a.mostRecentTs) return b.mostRecentTs - a.mostRecentTs;
      return asciiCompare(a.canonicalKey, b.canonicalKey);
    });

    return candidates;
  }

  function collectCatalogMarkers(catalog, customMarkers) {
    var collected = [];
    var seen = new Set();

    function addList(list) {
      if (!Array.isArray(list)) return;
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        if (!item || typeof item !== 'object') continue;
        var key = item.canonicalKey || item.id;
        if (!key || seen.has(key)) continue;
        seen.add(key);
        collected.push(item);
      }
    }

    if (Array.isArray(customMarkers)) {
      addList(customMarkers);
    } else if (customMarkers && typeof customMarkers === 'object') {
      addList(Object.values(customMarkers));
    }

    if (catalog) {
      if (typeof catalog.getAllMarkers === 'function') {
        addList(catalog.getAllMarkers(customMarkers));
      }
      addList(catalog.CATALOG);
      addList(catalog.MARKERS);
      addList(catalog.CATALOG_MARKERS);
      addList(catalog.DEFAULT_MARKERS);
      addList(catalog.SPECIES_CATALOG);
      addList(catalog.QUICK_MARKERS);
      addList(catalog.BUILT_IN_MARKERS);
      addList(catalog.BROAD_MARKERS);
      addList(catalog.SPECIES_MARKERS);
      addList(catalog.GENERAL_FALLBACK_MARKERS);
      if (catalog.CATALOG_BY_ID && typeof catalog.CATALOG_BY_ID === 'object') {
        addList(Object.values(catalog.CATALOG_BY_ID));
      }
      if (catalog.MARKERS_BY_ID && typeof catalog.MARKERS_BY_ID === 'object') {
        addList(Object.values(catalog.MARKERS_BY_ID));
      }
    }

    return collected;
  }

  function normalizeMarkerShape(marker) {
    if (!marker || typeof marker !== 'object') return null;
    var canonicalKey = marker.canonicalKey || marker.id || null;
    if (!canonicalKey) return null;
    return Object.assign({}, marker, {
      id: marker.id || canonicalKey,
      canonicalKey: canonicalKey
    });
  }

  function resolveMarkerRef(ref, catalog, customMarkers, markerListCache) {
    if (!ref) return null;
    if (typeof ref === 'object') {
      return normalizeMarkerShape(ref);
    }

    var idStr = String(ref);
    var list = markerListCache || collectCatalogMarkers(catalog, customMarkers);
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.canonicalKey === idStr || m.id === idStr || m.key === idStr) {
        return normalizeMarkerShape(m);
      }
    }

    var resolverFn =
      catalog &&
      (catalog.resolveMarkerById ||
        catalog.getMarkerById ||
        catalog.findMarker ||
        catalog.resolveMarker);
    if (typeof resolverFn === 'function') {
      var resolved = resolverFn.call(catalog, idStr, customMarkers);
      if (resolved) return normalizeMarkerShape(resolved);
    }

    if (catalog && typeof catalog.normalizeWildlifeIdentity === 'function') {
      var byQuickId = catalog.normalizeWildlifeIdentity(
        { quickMarkerId: idStr, markerId: idStr },
        customMarkers
      );
      if (byQuickId && byQuickId.canonicalKey) {
        return normalizeMarkerShape(byQuickId);
      }
    }

    return null;
  }

  function buildExcludedKeySet(excludedIds, catalog, customMarkers, markerListCache) {
    var set = new Set();
    if (!Array.isArray(excludedIds)) return set;
    for (var i = 0; i < excludedIds.length; i++) {
      var raw = excludedIds[i];
      if (!raw) continue;
      set.add(String(raw));
      var resolved = resolveMarkerRef(raw, catalog, customMarkers, markerListCache);
      if (resolved) {
        if (resolved.canonicalKey) set.add(resolved.canonicalKey);
        if (resolved.id) set.add(resolved.id);
      }
    }
    return set;
  }

  /**
   * Preserve prior slot indices for retained markers across outings/updates.
   * @param {Array<Object>} selectedMarkers
   * @param {Array<string>} previousSlotIds
   * @param {number} buttonCount
   * @returns {Array<Object>}
   */
  function stabilizeSlotPositions(selectedMarkers, previousSlotIds, buttonCount) {
    var markersArg = selectedMarkers;
    var prevIdsArg = previousSlotIds;
    var countArg = buttonCount;

    if (
      selectedMarkers &&
      !Array.isArray(selectedMarkers) &&
      typeof selectedMarkers === 'object'
    ) {
      markersArg = selectedMarkers.selectedMarkers || selectedMarkers.markers || [];
      prevIdsArg = selectedMarkers.previousSlotIds || [];
      countArg = selectedMarkers.buttonCount;
    }

    var count = clampButtonCount(countArg);
    var input = Array.isArray(markersArg) ? markersArg.slice(0, count) : [];

    if (!Array.isArray(prevIdsArg) || prevIdsArg.length === 0) {
      return input.map(function (m, idx) {
        return Object.assign({}, m, { slotIndex: idx });
      });
    }

    var prevIndexByKey = new Map();
    var limit = Math.min(prevIdsArg.length, count);
    for (var i = 0; i < limit; i++) {
      var key = prevIdsArg[i];
      if (key && !prevIndexByKey.has(key)) {
        prevIndexByKey.set(String(key), i);
      }
    }

    var slots = new Array(count);
    for (var s = 0; s < count; s++) slots[s] = null;
    var unplaced = [];

    for (var j = 0; j < input.length; j++) {
      var marker = input[j];
      if (!marker) continue;
      var mKey = marker.canonicalKey || marker.id;
      var prevIdx = prevIndexByKey.get(mKey);
      if (prevIdx !== undefined && prevIdx >= 0 && prevIdx < count && slots[prevIdx] === null) {
        slots[prevIdx] = marker;
      } else {
        unplaced.push(marker);
      }
    }

    var uIdx = 0;
    for (var k = 0; k < count && uIdx < unplaced.length; k++) {
      if (slots[k] === null) {
        slots[k] = unplaced[uIdx++];
      }
    }

    var output = [];
    for (var p = 0; p < count; p++) {
      if (slots[p] !== null) {
        output.push(Object.assign({}, slots[p], { slotIndex: output.length }));
      }
    }
    return output;
  }

  function formatCandidateExplanation(candidate, lookbackDays, area, isLocalTier) {
    var oCount = candidate.distinctOutings;
    var dCount = candidate.distinctDays;
    var outingNoun = oCount === 1 ? 'outing' : 'outings';
    var dayNoun = dCount === 1 ? 'day' : 'days';

    if (isLocalTier && area && area.name) {
      var localOutings = candidate.localOutings || oCount;
      var localNoun = localOutings === 1 ? 'outing' : 'outings';
      return (
        'Observed on ' +
        localOutings +
        ' ' +
        localNoun +
        ' in the past ' +
        lookbackDays +
        ' days (' +
        area.name +
        ').'
      );
    }

    if (dCount === oCount) {
      return (
        'Observed on ' +
        oCount +
        ' ' +
        outingNoun +
        ' in the past ' +
        lookbackDays +
        ' days.'
      );
    }

    return (
      'Observed on ' +
      dCount +
      ' ' +
      dayNoun +
      ' across ' +
      oCount +
      ' ' +
      outingNoun +
      ' in the past ' +
      lookbackDays +
      ' days.'
    );
  }

  function buildMarkerWithMeta(baseMarker, sourceTier, explanation, candidate) {
    return Object.assign({}, baseMarker, {
      sourceTier: sourceTier,
      explanation: explanation,
      score: candidate ? candidate.score : null,
      stats: candidate
        ? {
            distinctOutings: candidate.distinctOutings,
            distinctDays: candidate.distinctDays,
            encounterCount: candidate.encounterCount,
            observationCount: candidate.observationCount,
            mostRecentTs: candidate.mostRecentTs,
            isLocal: candidate.isLocal,
            localOutings: candidate.localOutings
          }
        : null
    });
  }

  /**
   * Resolve the ordered list of quick-marker buttons and diagnostics for
   * adaptive, seasonal, or manual mode.
   * @param {Object} params
   * @returns {Object}
   */
  function resolveQuickMarkers(params) {
    var opts = params || {};
    var cfg = opts.config || {};
    var catalog = getCatalog(opts);

    var rawMode = opts.mode || cfg.mode || 'adaptive';
    var mode =
      rawMode === 'manual' || rawMode === 'seasonal' || rawMode === 'adaptive'
        ? rawMode
        : 'adaptive';
    var buttonCount = clampButtonCount(
      opts.buttonCount !== undefined ? opts.buttonCount : cfg.buttonCount
    );
    var rawLookback = Number(
      opts.lookbackDays !== undefined ? opts.lookbackDays : cfg.lookbackDays
    );
    var lookbackDays = Number.isFinite(rawLookback) && rawLookback > 0 ? rawLookback : 30;
    var nowMs = resolveNowMs(opts.nowMs);

    var customMarkers =
      opts.customMarkers !== undefined && opts.customMarkers !== null
        ? opts.customMarkers
        : cfg.customMarkers !== undefined && cfg.customMarkers !== null
          ? cfg.customMarkers
          : [];
    var pinnedIds = Array.isArray(opts.pinnedIds)
      ? opts.pinnedIds
      : Array.isArray(cfg.pinnedIds)
        ? cfg.pinnedIds
        : [];
    var excludedIds = Array.isArray(opts.excludedIds)
      ? opts.excludedIds
      : Array.isArray(cfg.excludedIds)
        ? cfg.excludedIds
        : [];
    var manualIds = Array.isArray(opts.manualIds)
      ? opts.manualIds
      : Array.isArray(cfg.manualIds)
        ? cfg.manualIds
        : [];
    var previousSlotIds = Array.isArray(opts.previousSlotIds)
      ? opts.previousSlotIds
      : Array.isArray(cfg.previousSlotIds)
        ? cfg.previousSlotIds
        : Array.isArray(cfg.lastSlotIds)
          ? cfg.lastSlotIds
          : [];

    var localObservations = Array.isArray(opts.localObservations) ? opts.localObservations : [];
    var remoteObservations = Array.isArray(opts.remoteObservations) ? opts.remoteObservations : [];
    var recentObservations = Array.isArray(opts.recentObservations)
      ? opts.recentObservations
      : localObservations;

    var contextMaps = {
      outingsById: opts.outingsById || null,
      tripsById: opts.tripsById || null
    };

    var area = resolveEffectiveArea({
      areas: Array.isArray(opts.areas) ? opts.areas : cfg.areas,
      selectedAreaId: opts.selectedAreaId !== undefined ? opts.selectedAreaId : cfg.selectedAreaId,
      currentFix: opts.currentFix || null,
      recentObservations: recentObservations,
      nowMs: nowMs,
      catalog: catalog
    });

    var profileResolution = resolveSeasonalProfile({
      profiles: Array.isArray(opts.profiles) ? opts.profiles : cfg.seasonalProfiles,
      areaId: area.id,
      nowMs: nowMs,
      manualProfileId:
        opts.manualProfileId !== undefined ? opts.manualProfileId : cfg.manualProfileId,
      fallbackProfileId:
        opts.fallbackProfileId !== undefined ? opts.fallbackProfileId : cfg.fallbackProfileId,
      catalog: catalog
    });
    var profile = profileResolution.profile;

    var prepared = prepareAdaptiveObservations({
      localObservations: localObservations,
      remoteObservations: remoteObservations,
      lookbackDays: lookbackDays,
      nowMs: nowMs,
      customMarkers: customMarkers,
      catalog: catalog
    });

    var mergedWeights = Object.assign({}, opts.weights || {});
    if (mergedWeights.encounterWindowMinutes === undefined && Number.isFinite(Number(cfg.encounterWindowMinutes))) {
      mergedWeights.encounterWindowMinutes = Number(cfg.encounterWindowMinutes);
    }
    if (mergedWeights.encounterDistanceMiles === undefined && Number.isFinite(Number(cfg.encounterDistanceMiles))) {
      mergedWeights.encounterDistanceMiles = Number(cfg.encounterDistanceMiles);
    }

    var candidates = rankAdaptiveCandidates({
      records: prepared.records,
      area: area,
      lookbackDays: lookbackDays,
      nowMs: nowMs,
      weights: mergedWeights,
      contextMaps: contextMaps
    });

    var markerListCache = collectCatalogMarkers(catalog, customMarkers);
    var excludedSet = buildExcludedKeySet(excludedIds, catalog, customMarkers, markerListCache);
    var selected = [];
    var selectedKeys = new Set();

    function tryAddMarker(markerObj, sourceTier, explanation, candidate) {
      if (selected.length >= buttonCount) return false;
      if (!markerObj || !markerObj.canonicalKey) return false;
      if (selectedKeys.has(markerObj.canonicalKey)) return false;
      selectedKeys.add(markerObj.canonicalKey);
      selected.push(buildMarkerWithMeta(markerObj, sourceTier, explanation, candidate));
      return true;
    }

    if (mode === 'manual') {
      for (var mIdx = 0; mIdx < manualIds.length; mIdx++) {
        if (selected.length >= buttonCount) break;
        var mResolved = resolveMarkerRef(manualIds[mIdx], catalog, customMarkers, markerListCache);
        if (mResolved) {
          tryAddMarker(mResolved, 'manual', 'Configured in manual mode.', null);
        }
      }
      selected = selected.map(function (m, idx) {
        return Object.assign({}, m, { slotIndex: idx });
      });
    } else if (mode === 'seasonal') {
      for (var spIdx = 0; spIdx < pinnedIds.length; spIdx++) {
        if (selected.length >= buttonCount) break;
        var spResolved = resolveMarkerRef(pinnedIds[spIdx], catalog, customMarkers, markerListCache);
        if (spResolved) {
          tryAddMarker(spResolved, 'pinned', 'Pinned by user.', null);
        }
      }

      var seasonalRefs = Array.isArray(profile.markers) ? profile.markers : [];
      var seasonalLabel = (profile.name || 'Seasonal') + ' template.';
      for (var sIdx = 0; sIdx < seasonalRefs.length; sIdx++) {
        if (selected.length >= buttonCount) break;
        var sResolved = resolveMarkerRef(seasonalRefs[sIdx], catalog, customMarkers, markerListCache);
        if (sResolved && !excludedSet.has(sResolved.canonicalKey) && !excludedSet.has(sResolved.id)) {
          tryAddMarker(sResolved, 'seasonal_template', 'From ' + seasonalLabel, null);
        }
      }

      var generalRefsS = Array.isArray(catalog.GENERAL_FALLBACK_MARKERS)
        ? catalog.GENERAL_FALLBACK_MARKERS
        : [];
      for (var gsIdx = 0; gsIdx < generalRefsS.length; gsIdx++) {
        if (selected.length >= buttonCount) break;
        var gsResolved = resolveMarkerRef(generalRefsS[gsIdx], catalog, customMarkers, markerListCache);
        if (gsResolved && !excludedSet.has(gsResolved.canonicalKey) && !excludedSet.has(gsResolved.id)) {
          tryAddMarker(gsResolved, 'general_fallback', 'General wildlife fallback.', null);
        }
      }

      selected = stabilizeSlotPositions(selected, previousSlotIds, buttonCount);
    } else {
      // Adaptive mode:
      // Tier 1: Pinned markers
      for (var apIdx = 0; apIdx < pinnedIds.length; apIdx++) {
        if (selected.length >= buttonCount) break;
        var apResolved = resolveMarkerRef(pinnedIds[apIdx], catalog, customMarkers, markerListCache);
        if (apResolved) {
          tryAddMarker(apResolved, 'pinned', 'Pinned by user.', null);
        }
      }

      // Tier 2: Local ranked candidates
      for (var lIdx = 0; lIdx < candidates.length; lIdx++) {
        if (selected.length >= buttonCount) break;
        var lCand = candidates[lIdx];
        if (!lCand.isLocal) continue;
        if (excludedSet.has(lCand.canonicalKey)) continue;
        var lMarker = normalizeMarkerShape(lCand.identity);
        if (lMarker && excludedSet.has(lMarker.id)) continue;
        tryAddMarker(
          lMarker,
          'adaptive_local',
          formatCandidateExplanation(lCand, lookbackDays, area, true),
          lCand
        );
      }

      // Tier 3: Global ranked candidates
      for (var gIdx = 0; gIdx < candidates.length; gIdx++) {
        if (selected.length >= buttonCount) break;
        var gCand = candidates[gIdx];
        if (excludedSet.has(gCand.canonicalKey)) continue;
        var gMarker = normalizeMarkerShape(gCand.identity);
        if (gMarker && excludedSet.has(gMarker.id)) continue;
        tryAddMarker(
          gMarker,
          'adaptive_global',
          formatCandidateExplanation(gCand, lookbackDays, area, false),
          gCand
        );
      }

      // Tier 4: Active seasonal profile markers
      var profileMarkers = Array.isArray(profile.markers) ? profile.markers : [];
      var tplName = (profile.name || 'Seasonal') + ' template.';
      for (var tIdx = 0; tIdx < profileMarkers.length; tIdx++) {
        if (selected.length >= buttonCount) break;
        var tResolved = resolveMarkerRef(profileMarkers[tIdx], catalog, customMarkers, markerListCache);
        if (tResolved && !excludedSet.has(tResolved.canonicalKey) && !excludedSet.has(tResolved.id)) {
          tryAddMarker(tResolved, 'seasonal_template', 'From ' + tplName, null);
        }
      }

      // Tier 5: General fallback markers, then remaining catalog markers if needed
      var generalRefs = Array.isArray(catalog.GENERAL_FALLBACK_MARKERS)
        ? catalog.GENERAL_FALLBACK_MARKERS
        : [];
      for (var fIdx = 0; fIdx < generalRefs.length; fIdx++) {
        if (selected.length >= buttonCount) break;
        var fResolved = resolveMarkerRef(generalRefs[fIdx], catalog, customMarkers, markerListCache);
        if (fResolved && !excludedSet.has(fResolved.canonicalKey) && !excludedSet.has(fResolved.id)) {
          tryAddMarker(fResolved, 'general_fallback', 'General wildlife fallback.', null);
        }
      }

      for (var cIdx = 0; cIdx < markerListCache.length; cIdx++) {
        if (selected.length >= buttonCount) break;
        var cMarker = normalizeMarkerShape(markerListCache[cIdx]);
        if (cMarker && !excludedSet.has(cMarker.canonicalKey) && !excludedSet.has(cMarker.id)) {
          tryAddMarker(cMarker, 'catalog_fallback', 'Catalog wildlife fallback.', null);
        }
      }

      selected = stabilizeSlotPositions(selected, previousSlotIds, buttonCount);
    }

    var localEligibleObservations = 0;
    if (area && area.id !== 'general') {
      for (var eIdx = 0; eIdx < prepared.records.length; eIdx++) {
        if (matchObservationToArea(prepared.records[eIdx].obs, area, contextMaps)) {
          localEligibleObservations += 1;
        }
      }
    }

    var localCandidateCount = 0;
    for (var lcIdx = 0; lcIdx < candidates.length; lcIdx++) {
      if (candidates[lcIdx].isLocal) localCandidateCount += 1;
    }

    var usedGlobalFallback = selected.some(function (m) {
      return m.sourceTier === 'adaptive_global';
    });
    var usedSeasonalFallback = selected.some(function (m) {
      return (
        m.sourceTier === 'seasonal_template' ||
        m.sourceTier === 'general_fallback' ||
        m.sourceTier === 'catalog_fallback'
      );
    });

    return {
      mode: mode,
      buttonCount: buttonCount,
      area: area,
      profile: profile,
      lookbackDays: lookbackDays,
      computedAt: nowMs,
      markers: selected,
      candidates: candidates,
      diagnostics: {
        totalEligibleObservations: prepared.records.length,
        localEligibleObservations: localEligibleObservations,
        remoteIncludedCount: prepared.remoteIncludedCount,
        candidateCount: candidates.length,
        localCandidateCount: localCandidateCount,
        usedGlobalFallback: usedGlobalFallback,
        usedSeasonalFallback: usedSeasonalFallback
      }
    };
  }

  function createEngine(engineOptions) {
    var defaultCat =
      engineOptions && engineOptions.catalog ? engineOptions.catalog : engineOptions || Catalog;

    function withCatalog(fn) {
      return function (params) {
        var opts = Object.assign({ catalog: defaultCat }, params || {});
        if (params && params.catalog) opts.catalog = params.catalog;
        return fn(opts);
      };
    }

    return {
      MODULE_VERSION: MODULE_VERSION,
      DEFAULT_RANKING_WEIGHTS: DEFAULT_RANKING_WEIGHTS,
      GPS_VALIDITY_RULES: GPS_VALIDITY_RULES,
      formatLocalMonthDay: formatLocalMonthDay,
      formatLocalDateKey: formatLocalDateKey,
      isMonthDayInRange: isMonthDayInRange,
      rangeSpanDays: rangeSpanDays,
      resolveSeasonalProfile: withCatalog(resolveSeasonalProfile),
      haversineMiles: haversineMiles,
      evaluateQuickMarkerGpsFix: evaluateQuickMarkerGpsFix,
      hasTrustworthyLocation: hasTrustworthyLocation,
      resolveEffectiveArea: withCatalog(resolveEffectiveArea),
      matchObservationToArea: matchObservationToArea,
      prepareAdaptiveObservations: withCatalog(prepareAdaptiveObservations),
      rankAdaptiveCandidates: rankAdaptiveCandidates,
      stabilizeSlotPositions: stabilizeSlotPositions,
      resolveQuickMarkers: withCatalog(resolveQuickMarkers)
    };
  }

  return {
    MODULE_VERSION: MODULE_VERSION,
    DEFAULT_RANKING_WEIGHTS: DEFAULT_RANKING_WEIGHTS,
    GPS_VALIDITY_RULES: GPS_VALIDITY_RULES,
    formatLocalMonthDay: formatLocalMonthDay,
    formatLocalDateKey: formatLocalDateKey,
    isMonthDayInRange: isMonthDayInRange,
    rangeSpanDays: rangeSpanDays,
    resolveSeasonalProfile: resolveSeasonalProfile,
    haversineMiles: haversineMiles,
    evaluateQuickMarkerGpsFix: evaluateQuickMarkerGpsFix,
    hasTrustworthyLocation: hasTrustworthyLocation,
    resolveEffectiveArea: resolveEffectiveArea,
    matchObservationToArea: matchObservationToArea,
    prepareAdaptiveObservations: prepareAdaptiveObservations,
    rankAdaptiveCandidates: rankAdaptiveCandidates,
    stabilizeSlotPositions: stabilizeSlotPositions,
    resolveQuickMarkers: resolveQuickMarkers,
    createEngine: createEngine
  };
});
