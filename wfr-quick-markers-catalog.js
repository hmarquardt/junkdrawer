(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WFRQuickMarkersCatalog = factory();
  }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var MODULE_VERSION = '2026.12.13.3';
  var DEFAULT_BUTTON_COUNT = 6;
  var MAX_BUTTON_COUNT = 12;

  var VALID_WILDLIFE_CATEGORIES = {
    bird: true,
    reptile: true,
    amphibian: true,
    mammal: true,
    fish: true,
    insect: true,
    arachnid: true,
    plant: true,
    fungus: true,
    other: true
  };

  var EXCLUDED_CATEGORIES = {
    weather: true,
    habitat: true
  };

  var REJECTED_GENERIC_KEYS = {
    '': true,
    unknown: true,
    unidentified: true,
    'field mark': true,
    fieldmark: true,
    sighting: true,
    observation: true,
    mark: true,
    none: true,
    'n a': true,
    na: true,
    other: true
  };

  var VALID_MODES = {
    adaptive: true,
    seasonal: true,
    manual: true
  };

  var VALID_LOOKBACK_DAYS = {
    7: true,
    14: true,
    30: true,
    60: true,
    90: true
  };

  var GENERAL_FALLBACK_MARKERS = [
    'bald_eagle',
    'vulture',
    'turtle',
    'great_blue_heron',
    'deer',
    'snake',
    'goose',
    'duck',
    'great_egret',
    'cormorant',
    'kingfisher',
    'muskrat',
    'eagle'
  ];

  var DEFAULT_MANUAL_IDS = [
    'bald_eagle',
    'vulture',
    'turtle',
    'great_blue_heron',
    'snake',
    'deer'
  ];

  /**
   * Inline SVG silhouettes (48x48 viewBox, currentColor-based, zero external URLs or scripts).
   */
  var ICONS = {
    bald_eagle:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M21 15c-6.5-5.2-13.6-6.2-17-3.4 2.7 1.3 4.8 2.8 6.3 4.6-3.2.5-5.4 1.6-6.8 3.2 2.9.2 5.4.8 7.5 2-2.2 1.1-3.8 2.4-4.7 4 3-.4 5.8-.1 8.5.9l4.2 3.2c1.1.8 2.4 1.2 3.8 1.2h2.4c1.4 0 2.7-.4 3.8-1.2l4.2-3.2c2.7-1 5.5-1.3 8.5-.9-.9-1.6-2.5-2.9-4.7-4 2.1-1.2 4.6-1.8 7.5-2-1.4-1.6-3.6-2.7-6.8-3.2 1.5-1.8 3.6-3.3 6.3-4.6-3.4-2.8-10.5-1.8-17 3.4l-3 2.4z"/>' +
      '<path fill="#ffffff" fill-opacity="0.94" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" d="M24 8.2c2.2 0 3.7 1.3 3.9 3.2l2.1.8-1.8 1.1c-.4 1.9-1.9 3.2-4.2 3.2s-3.8-1.3-4.2-3.2l-.3-1.6c.4-2.1 2.2-3.5 4.5-3.5z"/>' +
      '<path fill="#ffffff" fill-opacity="0.94" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" d="M20.2 30.8h7.6l1.7 8.4c-3.5 1.8-7.5 1.8-11 0z"/>' +
      '</svg>',

    eagle:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M24 10.5c1.8 0 3.1 1.1 3.5 2.7l2.6.9-2.2 1.3 2.3 1.7c6.4-4.9 13.4-5.7 16.3-3-2.6 1.2-4.6 2.7-6 4.4 3 .5 5.1 1.5 6.4 3-2.8.2-5.1.8-7.1 1.9 2.1 1.1 3.6 2.3 4.4 3.8-2.9-.4-5.6-.1-8.2.9l-5.3 3.6 2 8.7c-3.8 1.8-7.6 1.8-11.4 0l2-8.7-5.3-3.6c-2.6-1-5.3-1.3-8.2-.9.8-1.5 2.3-2.7 4.4-3.8-2-.9-4.3-1.7-7.1-1.9 1.3-1.5 3.4-2.5 6.4-3-1.4-1.7-3.4-3.2-6-4.4 2.9-2.7 9.9-1.9 16.3 3l2.3-1.7-.4-1.8c.4-1.7 1.8-3 3.8-3z"/>' +
      '</svg>',

    vulture:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M3.5 17.5c4.5-3.4 10.5-1.6 15.8 4.4l2.7 2.8c.4-1.7 1.2-2.7 2.2-2.7 1.1 0 1.8.8 2.4 2.1l2.5-2.2c5.2-6 11.1-7.8 15.4-4.4-2.1 1.4-3.6 2.8-4.6 4.3 2 .3 3.7.9 4.9 1.9-2.2.4-4.1 1.1-5.8 2.2-2.5 1.7-5.8 4.5-10.3 6.8l-1.9 5.5c-1.8.7-3.8.7-5.6 0l-1.9-5.5C14.8 30.4 11.5 27.6 9 25.9c-1.7-1.1-3.6-1.8-5.8-2.2 1.2-1 2.9-1.6 4.9-1.9-1-1.5-2.5-2.9-4.6-4.3z"/>' +
      '<circle fill="currentColor" cx="24" cy="18.2" r="2.2" opacity="0.85"/>' +
      '<path fill="currentColor" d="M25.6 18.2l2.3.7-2 .9z"/>' +
      '</svg>',

    hawk:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M27.5 7.5c2.2 0 3.7 1.4 3.9 3.3l2.6.8-2.2 1.4c-.3 1-.9 1.7-1.7 2.3 2.5 2.4 3.7 6.3 2.7 11.4-.6 3-1.9 5.6-3.7 7.6l2.3 8.8-5 .8-2.6-7.6h-2.5l-1.2 4.4-2.5-.4 1.1-4.2c-2.6-.7-4.5-2.6-5.2-5.4-1-4.1.6-9.5 4.9-14.2 1.7-1.8 3.6-3.4 5.1-4.9.7-2.4 2.2-4.1 4-4.1z"/>' +
      '<path fill="currentColor" opacity="0.45" d="M12 37.5h24v2H12z"/>' +
      '</svg>',

    owl:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M16.5 7.5l3.2 2.4c1.4-.5 2.8-.7 4.3-.7s2.9.2 4.3.7l3.2-2.4.8 4.4c1.7 1.6 2.5 3.8 2.2 6.2 2.2 3.1 2.9 7.6 1.5 12.1-1.2 4-4.1 6.9-7.8 7.8l-1.4 4.3H21l-1.4-4.3c-3.7-.9-6.6-3.8-7.8-7.8-1.4-4.5-.7-9 1.5-12.1-.3-2.4.5-4.6 2.2-6.2l1-4.4z"/>' +
      '<circle fill="#ffffff" fill-opacity="0.88" cx="20.2" cy="15.8" r="2.2"/>' +
      '<circle fill="#ffffff" fill-opacity="0.88" cx="27.8" cy="15.8" r="2.2"/>' +
      '<circle fill="currentColor" cx="20.2" cy="15.8" r="1"/>' +
      '<circle fill="currentColor" cx="27.8" cy="15.8" r="1"/>' +
      '<path fill="#ffffff" fill-opacity="0.7" d="M24 17.5l1.3 2.1-1.3 1.4-1.3-1.4z"/>' +
      '</svg>',

    heron:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M31 7.2c1.6 0 2.9 1 3.2 2.3l8.3.9-8.1 1.6c-.4 1.3-1.6 2.1-3.1 2.3-2.9.4-3.7 2.8-1.6 5.2 2.4 2.7 1.9 6.6-1.7 9-3.6 2.4-8.4 3.1-13.5 1.8l-5.8 2.3 3.9-4.1c1.1-3.1 3.8-5.4 7.8-6.4 4.2-1 7.5-2.6 8.3-4.6.8-2-.5-4-2.2-5.4-1.3-1.1-1-3.4.9-4.3.7-.4 1.5-.6 2.4-.6zm-9.4 22.8h2.2l.8 13.5h-2.1zm5.2-.4h2.1l2.2 13.9h-2.1z"/>' +
      '</svg>',

    egret:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M32 6.8c1.5 0 2.7.9 3 2.1l7.8.7-7.7 1.4c-.4 1.1-1.5 1.9-2.8 2.1-2.6.4-3.2 2.9-1.1 5.3 2.3 2.7 1.8 6.6-1.9 8.9-3.5 2.2-8.2 2.8-13 1.6l-7.1 2.6 4.7-4.3c1.2-3 4-5.2 7.8-6.1 4-1 7-2.5 7.7-4.5.7-1.9-.5-3.9-2.1-5.2-1.2-1-.9-3.2.9-4.1.6-.3 1.3-.5 2.1-.5zm-15 21.8c-3.8 1-7.4.6-10.2-1.2 2.5 2.7 6 4 9.9 3.6zm4.5 1.4h1.9l.7 13.5h-1.9zm4.9-.4h1.9l2 13.9h-1.9z"/>' +
      '</svg>',

    goose:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M31.5 7.5c1.8 0 3.2 1.2 3.4 2.9l5.6 1.2-5.4 1.4c-.3 1.3-1.2 2.3-2.3 2.8l-.6 7.8c2.6 2.1 3.4 5.7 1.5 9.1-2 3.5-6.6 5.4-12.5 5.2-4.6-.1-8.5-1.5-11.2-3.9l-3.9 1 2.4-2.8c.5-3.6 3.5-6.5 8.1-7.5 3.6-.8 6.8-.3 9.2 1.1l1.2-9.9c-.4-1.1-.6-2.4-.3-3.7.5-2.8 2.4-4.7 4.8-4.7zm-9.5 29.8h2.2l.4 5.5h3.2v1.8h-5.8zm4.8-.2h2.2l.4 5.7h3.1v1.8h-5.7z"/>' +
      '</svg>',

    duck:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M32.5 13c2.4 0 4.3 1.8 4.4 4.1l6.1 1.4c-1.8 1.2-4 1.7-6.4 1.6-.6 1.1-1.5 2-2.7 2.5-.5 2.2.3 4.3 1.7 6.1-1.6 3.9-6.2 6.5-12.8 6.5-7 0-12.7-2.9-14.6-7.3l-4.2-3.4 6.1.9c2.5-2.1 6.3-3.2 10.6-3.1 2.9.1 5.4.7 7.4 1.7.7-1.6.9-3.4.3-5.1-.5-1.5-.3-3.2.8-4.4.8-1 2-1.5 3.3-1.5z"/>' +
      '<path fill="currentColor" opacity="0.4" d="M6 38.2c4.5 1.4 9 1.4 13.5 0 4.5 1.4 9 1.4 13.5 0 3 .9 6 1.2 9 .5v1.9c-3 .6-6 .4-9-.5-4.5 1.3-9 1.3-13.5 0-4.5 1.3-9 1.3-13.5 0z"/>' +
      '</svg>',

    cormorant:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M33.2 8.2c1.7 0 3.1 1.1 3.4 2.6l7.1-.7c-.7 1.3-2 2.2-3.7 2.4l-2.8.3c-.4 1.5-1.5 2.7-2.9 3.2l-.7 8.4c1.9 2.2 2.1 5.6.3 8.6-2.2 3.6-7.4 5.3-14.2 4.8-4.7-.3-8.8-1.9-11.8-4.4l-3.7.7 2.5-2.8c1-3.3 4.1-5.8 8.7-6.5 3.4-.5 6.8 0 9.6 1.4l2.1-10.3c-.3-1.1-.4-2.3 0-3.5.7-2.6 2.8-4.2 5.1-4.2zm-12.4 29h2.2v5.4h2.9v1.8h-5.1zm5.2-.2h2.2v5.6h2.8v1.8H26z"/>' +
      '</svg>',

    kingfisher:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M24.2 9.4l2.2 1.8 2.4-1.2.4 2.5 2.3-.3-.9 2.3 10.9 1.5-10.5 2.3c-.3 1.2-1 2.2-1.9 3 2.1 2.7 2.4 6.5.5 10-1.2 2.3-3.1 4-5.4 5l-5.7 5.9-2.8-1.4 3.5-5.6c-2.5-1.4-4-4-4.1-7-.1-3.8 2.1-7.6 5.9-10 .8-.5 1.6-.9 2.4-1.2-.2-2 .6-4 2.1-5.3.7-.7 1.6-1.1 2.7-1.3z"/>' +
      '<path fill="currentColor" opacity="0.45" d="M12 39.5h22v2H12z"/>' +
      '</svg>',

    crane:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M32.6 6.5c1.5 0 2.7.9 3 2.1l7.9.9-7.8 1.4c-.3 1.1-1.3 1.9-2.6 2.1l-.4 8.2c2.2 2.1 2.6 5.4.8 8.1-2 3-6.1 4.4-11.2 3.9-2.5-.2-4.8-1-6.7-2.1l-4.2 3.7c-.4-2.3.1-4.6 1.3-6.5l-4.1 1.6 2.6-3.1c1.8-2.3 4.8-3.8 8.4-4.1 2.9-.2 5.6.3 7.8 1.5l1.1-9.9c-.4-1-.6-2.2-.3-3.4.5-2.6 2.2-4.4 4.4-4.4zm-11.1 26h2v12h-2zm4.8-.3h2l2.1 12.3h-2z"/>' +
      '</svg>',

    pelican:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M28.2 9.5c2 0 3.7 1.3 4.1 3.2l11.2 1.2c-.9 4.5-5.6 6.9-11.3 5.5-.6 1-1.3 1.8-2.1 2.5 2.7 2.6 3.5 6.8 1.3 10.6-2.4 4.1-7.8 6-14.6 5.3-5.1-.5-9.2-2.7-11.8-6l-2.4-2.9 5.5 1c2.5-3.4 6.9-5.3 12-5.1 2.5.1 4.8.7 6.8 1.7l.7-7.7c-.7-1.1-1.1-2.5-.9-3.9.4-3.1 2.6-5.4 5.5-5.4z"/>' +
      '<path fill="currentColor" opacity="0.4" d="M7 39.2h34v1.9H7z"/>' +
      '</svg>',

    turkey:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M18.5 9.5c-5.8 0-10.8 4.4-11.5 10.4-.5 4.2 1.1 8.2 4 10.7 1.4 3.4 4.9 5.5 9.1 5.5 2.7 0 5.1-.9 7-2.4l.4 6.8h2v-6.9c1.2-.8 2.2-1.8 2.9-3l-.3 9.9h2l.3-12.1c1.3-2.5 1.8-5.4 1.3-8.4l1.1-5.8c1.5-.3 2.8-1.4 3-3l2.6.6-2.3 1.3c-.2 1.2-.8 2.2-1.7 2.9l-.3 4.5c2.2-1.9 3.6-4.7 3.6-7.8 0-1.6-.4-3.1-1.1-4.5l-1.9 1.8c-.4-1.9-1.8-3.4-3.7-3.6-2.2-.2-4.1 1.4-4.4 3.6-.3 1.7.4 3.4 1.7 4.4l-1.2 4.3c-1.8-2.3-4.6-3.7-7.7-3.7l-.5-4.7c-1.2-2.7-3.3-4.9-6.1-4.9z"/>' +
      '</svg>',

    shorebird:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M31.5 13.5c2.2 0 4 1.6 4.2 3.7l8.3 1.5-8.2 1.1c-.4 1.3-1.3 2.4-2.4 3.1.4 2.8-1 5.6-3.8 7.4-3.1 2-7.5 2.4-12 1.2l-6.6 1.5 4.4-3.1c1.6-2.8 4.9-4.9 9-5.6 1.4-.2 2.8-.3 4-.1l.6-4.1c-.9-.9-1.4-2.1-1.2-3.4.4-1.9 1.9-3.2 3.7-3.2zm-10.2 18h2v10.5h3v1.6h-5zm4.8-.4h2v10.9h2.9v1.6h-4.9z"/>' +
      '</svg>',

    turtle:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M24 12.2c-6.4 0-11.2 5.4-11.2 12.2 0 6.5 4.6 11.4 11.2 11.4s11.2-4.9 11.2-11.4c0-6.8-4.8-12.2-11.2-12.2zm0-6.2c2.1 0 3.6 1.8 3.6 4.1 0 1-.4 1.9-1 2.6h-5.2c-.6-.7-1-1.6-1-2.6 0-2.3 1.5-4.1 3.6-4.1zm-11 9.4l-4.8-2.2c-1.5-.7-2.9.8-2 2.3l2.9 4.5c1.1-1.8 2.4-3.4 3.9-4.6zm22 0c1.5 1.2 2.8 2.8 3.9 4.6l2.9-4.5c.9-1.5-.5-3-2-2.3zm-22.5 15.2l-3.5 4c-1.1 1.2 0 3.1 1.6 2.6l5.2-1.8c-1.3-1.3-2.5-2.9-3.3-4.8zm23 0c-.8 1.9-2 3.5-3.3 4.8l5.2 1.8c1.6.5 2.7-1.4 1.6-2.6zm-13 5.2h3l-1.5 5.8z"/>' +
      '<path fill="#ffffff" fill-opacity="0.28" d="M24 15.6l4.8 3.5v8.2L24 30.8l-4.8-3.5v-8.2z"/>' +
      '</svg>',

    snake:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M33.5 8.5c3.2 0 5.5 2 5.5 4.4 0 2.3-2.1 4-4.9 4.2-.8 0-1.6-.1-2.2-.3-2.7-.6-5 .2-5.3 1.6-.3 1.3 1.4 2.4 4.8 3.4 5 1.5 8.1 3.9 7.8 7.5-.3 3.7-4.1 6-10 6.1-5.1.1-8.5 1.3-8.6 3.1-.1 1.6 2 2.6 5.6 2.6 4.1 0 7.7-1.1 10.6-2.9l1.2 1.9c-3.3 2.3-7.6 3.5-12.1 3.4-5.7-.1-9.4-2.3-9.3-5.7.1-3.8 4.4-6.1 11.1-6.2 4.2-.1 6.7-1.1 6.9-2.6.2-1.4-1.5-2.6-4.9-3.6-5.2-1.5-8.1-4-7.6-7.6.5-3.4 4-5.5 8.8-4.7.8.1 1.5.1 2.1 0 .6-.1 1-.5 1-1.1 0-.9-1.1-1.6-2.5-1.6l-1.2-1.9c1.1-.6 2.2-1 3.2-1z"/>' +
      '<path fill="currentColor" d="M38.5 12.2l4.2-1.1-2.1 1.6 2.1 1.6z"/>' +
      '</svg>',

    frog:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M27.5 11.5c2 0 3.6 1.5 3.7 3.4 3.4 1 6.4 3 8.1 5.6 1.4 2.1.6 4.8-1.6 5.8-2.3 1.1-5.2.9-7.9 0l2.8 8.7H37v2.4h-6.6l-2.3-6.6c-2.8.8-5.9.9-8.8.1-4.8 3.1-9.2 4.1-11.5 2.5-2.1-1.4-1.7-4.7 1.1-7.4 2.3-2.2 5.4-3.4 8.5-3.6 1.7-3.9 5-7.4 8.2-8.7.5-1.3 1.7-2.2 3.2-2.2zm-12 19.6c-2.1.2-4.1 1.1-5.2 2.2-.8.8-.7 1.6 0 1.9 1.1.5 3.5-.4 6-2.1l-.8-2z"/>' +
      '<circle fill="#ffffff" fill-opacity="0.88" cx="27.6" cy="14.6" r="1.3"/>' +
      '</svg>',

    muskrat:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M31.5 18.2c2.2-.4 4.4.4 5.9 2.1l2.8 3.1c.6.7.4 1.8-.4 2.2l-2.9 1.4c-.9 2.5-3.2 4.4-6.3 5l1.3 3.4h-3.1l-1.5-3h-5.6l-1.3 3h-3.1l1.2-3.2c-2.5-.8-4.5-2.4-5.7-4.5-3.8 1.5-6.9 3.6-8.7 6.3l-1.5-1.2c2.1-3.3 5.7-5.8 9.9-7.2-.2-4.6 3.5-8.5 9.2-9.2 3.1-.4 6.2.4 8.6 2-.2-.9-.1-1.8.7-2.3.7-.4 1.6-.3 2.2.3.5.6.5 1.4.2 2z"/>' +
      '<circle fill="#ffffff" fill-opacity="0.85" cx="35.8" cy="22.4" r="1"/>' +
      '</svg>',

    beaver:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M32 16c2.5 0 4.8 1.1 6.3 3.1l2.7 3.5c.6.8.2 2-.8 2.4l-2.6 1c-.8 2.8-3.1 4.9-6.2 5.6l1.3 3.5h-3.2l-1.5-3.1h-5.4l-1.3 3.1h-3.1l1.1-3.2c-2.1-.6-3.9-1.8-5.1-3.4-1.8 2.2-4.9 4.5-8.3 5.2-2.4.5-3.6-.8-2.8-2.6 1-2.3 4.2-4.5 7.9-5.2.6-5.2 4.9-9.2 10.8-9.8 3.2-.3 6.2.4 8.5 2-.1-.8.2-1.6.9-2 .5-.3 1.2-.3 1.8-.1z"/>' +
      '<path fill="#ffffff" fill-opacity="0.3" d="M5.5 31.8c2-.5 4.2-1.8 5.6-3.2l-1.2-1c-1.8 1-3.5 2.3-4.4 4.2z"/>' +
      '</svg>',

    deer:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M34.5 6.5l1.2 3.4 2.5-2.1.8 1.2-2.6 2.4 2.1.5-.3 1.3-2.5-.5-.9 1.6c1.5.7 2.8 1.8 3.7 3.2l2.3 1.9c.5.4.3 1.2-.3 1.4l-3.3 1c-.8.3-1.7.1-2.4-.4l-1.8 4.4c.5 2.4.1 5-.9 7.2l1.8 10.6h-2.1l-1.9-9.1c-2 .5-4.3.7-6.6.4l-1.3 8.7h-2l1-9c-1.5-.3-2.9-.8-4.1-1.5l-2.4 10.5h-2l1.9-11.2c-1.3-1.4-2.1-3.2-2.3-5.3l-2.4-2.2 2.9-.4c1.3-2.7 4.4-4.5 8.4-4.7 3.1-.2 6 .5 8.1 1.7l2.5-6.6c-.4-.7-.5-1.6-.2-2.5l-1.9-2.8 1.2-.9 1.7 2.4 1.3-3.9z"/>' +
      '</svg>',

    fox:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M34.5 11.5l1.6 4.4 2.7-3.4.5 4.8 4.4 2.6c.7.4.6 1.5-.2 1.8l-4.2 1.3c-.7 1.3-1.7 2.3-2.9 3l-.2 5.4 2.1 10.1h-2.2l-2.2-8.2c-2.2.7-4.8.9-7.5.6l-1.5 7.6h-2.2l1.2-8c-1.4-.4-2.6-1-3.7-1.9l-2.2 9.9h-2.2l1.7-11.2c-3.9 2.2-8.8 2.6-12.5.4 2.8-2.9 6.6-4.7 10.8-4.8 1.7-2.6 4.6-4.4 8.3-4.6 2.9-.2 5.7.6 7.8 2.1l1.8-4.5.8-7.4z"/>' +
      '</svg>',

    raccoon:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M34 15.2l1.8 2.6 2.2-1.8.4 3 3.2 2.4c.6.5.4 1.5-.4 1.8l-3 .9c-.7 1.7-1.9 3.1-3.4 4.1l1.2 9.3h-2.5l-1.4-7.4c-2.4.8-5.1 1-7.8.6l-1.3 6.8h-2.5l1-7.4c-1.5-.5-2.8-1.4-3.8-2.5l-2 9.9h-2.5l1.5-10.5c-4.2 1.9-8.9 2.7-12.5 1.3 1.7-3.2 5.4-5.7 10.2-6.3 1.4-3.5 4.9-5.9 9.5-6.2 3.2-.2 6.3.7 8.6 2.5l2.1-3.1z"/>' +
      '<path fill="#ffffff" fill-opacity="0.78" d="M36.2 20.5h3.2v1.8h-3.2z"/>' +
      '<path fill="#ffffff" fill-opacity="0.65" d="M7.8 26.8l1.6 1.5-1.1 1.4-1.6-1.5zm3.4-1.3l1.5 1.6-1.2 1.3-1.5-1.6z"/>' +
      '</svg>',

    squirrel:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M17.5 8.5c-5.4 0-9.5 4.4-9.5 10.6 0 4.6 2.4 8.7 6.1 11.4-2.1 2.2-2.6 5.5-1.1 8.1 1.2 2 3.5 3.1 6.3 3.1h13.2v-2.4H26c.8-1.6 1.2-3.5 1.2-5.5 0-3.3-1.4-6.4-3.8-8.3l3.6-2.2c2.5 1.2 5.5 1 7.6-.7l3.2-2.5c.6-.5.5-1.5-.2-1.8l-3.1-1.3c-.2-1.6-.9-3-2-4l.9-2.8-2.4 1.6c-1.6-.6-3.4-.5-4.9.3-1.8 1-3 2.8-3.3 4.8-1.6.9-2.9 2.3-3.8 3.9-2.3-1.5-3.8-4.2-3.8-7.4 0-3.6 2-6.1 4.6-6.1 2 0 3.5 1.3 4 3.4l2.4-.7c-.8-3.6-3.4-5.7-6.8-5.7z"/>' +
      '</svg>',

    rabbit:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M29.5 7.5c1.5 0 2.5 1.9 2.1 5l-.6 4.7c.9-.8 1.9-1.9 2.7-3.4 1.2-2.4 2.7-3.8 3.9-3.3 1.1.5 1.1 2.7 0 5.1-.7 1.6-1.7 3-2.7 4 1.9 1.1 3.1 3 3.1 5.1 0 1.9-.9 3.6-2.4 4.7l-3.3 1.3c-1.2 2.4-2.8 4.4-4.7 5.7l4.3 2.9v2.2H24l-2.3-2.5c-2.6.5-5.3.2-7.6-.8-1.1.9-2.7 1.1-3.9.2-1.4-1-1.6-3-.5-4.3.7-.8 1.7-1.1 2.7-.9.3-4.8 4.1-9 9.7-9.8 2.2-.3 4.3 0 6.1.7-.7-1.3-1-2.9-.7-4.7l.7-5.6c.4-3.6 1.5-6 3-6z"/>' +
      '</svg>',

    generic_bird:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M31.5 12.5c2.6 0 4.6 1.9 4.8 4.3l5.7 1.6-5.6 1.5c-.4 1.5-1.3 2.8-2.5 3.7.4 3.4-1.3 6.9-4.5 9-3.6 2.4-8.4 3.1-13.2 1.8l-7.2 3.1 4.8-4.9c1.3-3.5 4.4-6.3 8.6-7.4 2.4-.6 4.7-.6 6.7-.1-.5-1.3-.7-2.8-.4-4.3.5-2.6 2.5-4.3 4.8-4.3zm-11 20.5h2.1v8.2h-2.1zm5.2-.4h2.1v8.6h-2.1z"/>' +
      '</svg>',

    generic_reptile:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M35.5 10.5c2.2 0 4 1.5 4.2 3.4l2.8 1.5-2.8 1.2c-.3 1.4-1.2 2.5-2.5 3.2l2.9 3.6-1.8 1.4-2.8-3.4c-1.5 2.4-3.7 4.4-6.4 5.9l2.4 4.2-2 1.1-2.4-4.2c-2.6 1-5.5 1.4-8.3 1.2-4.6 1.9-8.8 4.6-11.8 8.3l-1.7-1.4c3.4-4.2 8-7.2 13.1-9.2 3.6-.3 7.1-1.5 9.8-3.5l-3.4-2.8 1.5-1.7 3.6 2.9c1.2-1.4 2-3.1 2.2-5l-3.2-1.2.8-2 2.7 1c.4-2.3 2-4.3 4.1-4.3z"/>' +
      '</svg>',

    generic_mammal:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<ellipse fill="currentColor" cx="14.5" cy="17.5" rx="3.4" ry="4.6" transform="rotate(-14 14.5 17.5)"/>' +
      '<ellipse fill="currentColor" cx="21.5" cy="12.5" rx="3.2" ry="4.5" transform="rotate(-4 21.5 12.5)"/>' +
      '<ellipse fill="currentColor" cx="28.8" cy="13.2" rx="3.2" ry="4.5" transform="rotate(8 28.8 13.2)"/>' +
      '<ellipse fill="currentColor" cx="35" cy="18.8" rx="3.3" ry="4.5" transform="rotate(18 35 18.8)"/>' +
      '<path fill="currentColor" d="M24 21.5c-5.4 0-10.2 4.8-10.2 10.2 0 3.7 2.8 6.2 6.3 5.5 2.6-.5 5.2-.5 7.8 0 3.5.7 6.3-1.8 6.3-5.5 0-5.4-4.8-10.2-10.2-10.2z"/>' +
      '</svg>',

    generic_amphibian:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M31.5 10.5c2.2 0 4 1.6 4.2 3.7 2.5 1.4 3.5 4.2 2.2 6.6-.8 1.5-2.2 2.5-3.9 2.9l3.3 3.7-1.8 1.5-3.4-3.8c-1.8 1.6-4.1 2.7-6.7 3.1l2.2 5.3-2.1.9-2.2-5.3c-2.6.2-5.1-.4-7.2-1.6-3.7 2.4-6.9 5.9-8.8 10.3l-2-.9c2.2-5 5.8-8.9 10.1-11.6 1.5-3.6 4.8-6.4 9-7.4.6-4.1 3.7-7.4 7.1-7.4z"/>' +
      '</svg>',

    generic_wildlife:
      '<svg viewBox="0 0 48 48" width="36" height="36" aria-hidden="true" focusable="false">' +
      '<path fill="currentColor" d="M24 8.5c-8.2 0-14.5 6.3-14.5 14.5 0 7.1 5.4 13.8 14.5 16.5 9.1-2.7 14.5-9.4 14.5-16.5 0-8.2-6.3-14.5-14.5-14.5zm0 5.5c2.3 0 4.2 1.9 4.2 4.2s-1.9 4.2-4.2 4.2-4.2-1.9-4.2-4.2 1.9-4.2 4.2-4.2zm-7.5 13.5c0-3.2 3.4-5.2 7.5-5.2s7.5 2 7.5 5.2c0 2.7-3.4 5.5-7.5 6.8-4.1-1.3-7.5-4.1-7.5-6.8z"/>' +
      '</svg>'
  };

  /**
   * Curated built-in wildlife catalog.
   * Broad taxonomic labels strictly preserve scientificName: null to prevent fabrication.
   */
  var CATALOG = [
    {
      id: 'bald_eagle',
      label: 'Bald Eagle',
      scientificName: 'Haliaeetus leucocephalus',
      taxonRank: 'species',
      category: 'bird',
      icon: 'bald_eagle',
      aliases: ['bald eagle', 'haliaeetus leucocephalus']
    },
    {
      id: 'eagle',
      label: 'Eagle',
      scientificName: null,
      taxonRank: 'group',
      category: 'bird',
      icon: 'eagle',
      aliases: ['eagle', 'eagles']
    },
    {
      id: 'vulture',
      label: 'Vulture',
      scientificName: null,
      taxonRank: 'family',
      category: 'bird',
      icon: 'vulture',
      aliases: ['vulture', 'vultures']
    },
    {
      id: 'turkey_vulture',
      label: 'Turkey Vulture',
      scientificName: 'Cathartes aura',
      taxonRank: 'species',
      category: 'bird',
      icon: 'vulture',
      aliases: ['turkey vulture', 'turkey vultures', 'cathartes aura']
    },
    {
      id: 'black_vulture',
      label: 'Black Vulture',
      scientificName: 'Coragyps atratus',
      taxonRank: 'species',
      category: 'bird',
      icon: 'vulture',
      aliases: ['black vulture', 'black vultures', 'coragyps atratus']
    },
    {
      id: 'hawk',
      label: 'Hawk',
      scientificName: null,
      taxonRank: 'family',
      category: 'bird',
      icon: 'hawk',
      aliases: ['hawk', 'hawks']
    },
    {
      id: 'red_tailed_hawk',
      label: 'Red-tailed Hawk',
      scientificName: 'Buteo jamaicensis',
      taxonRank: 'species',
      category: 'bird',
      icon: 'hawk',
      aliases: ['red-tailed hawk', 'red tailed hawk', 'redtailed hawk', 'buteo jamaicensis']
    },
    {
      id: 'osprey',
      label: 'Osprey',
      scientificName: 'Pandion haliaetus',
      taxonRank: 'species',
      category: 'bird',
      icon: 'hawk',
      aliases: ['osprey', 'ospreys', 'pandion haliaetus']
    },
    {
      id: 'american_kestrel',
      label: 'American Kestrel',
      scientificName: 'Falco sparverius',
      taxonRank: 'species',
      category: 'bird',
      icon: 'hawk',
      aliases: ['american kestrel', 'kestrel', 'falco sparverius']
    },
    {
      id: 'owl',
      label: 'Owl',
      scientificName: null,
      taxonRank: 'order',
      category: 'bird',
      icon: 'owl',
      aliases: ['owl', 'owls']
    },
    {
      id: 'great_blue_heron',
      label: 'Great Blue Heron',
      scientificName: 'Ardea herodias',
      taxonRank: 'species',
      category: 'bird',
      icon: 'heron',
      aliases: ['great blue heron', 'gbh', 'ardea herodias']
    },
    {
      id: 'green_heron',
      label: 'Green Heron',
      scientificName: 'Butorides virescens',
      taxonRank: 'species',
      category: 'bird',
      icon: 'heron',
      aliases: ['green heron', 'green herons', 'butorides virescens']
    },
    {
      id: 'great_egret',
      label: 'Great Egret',
      scientificName: 'Ardea alba',
      taxonRank: 'species',
      category: 'bird',
      icon: 'egret',
      aliases: ['great egret', 'ardea alba']
    },
    {
      id: 'goose',
      label: 'Goose',
      scientificName: null,
      taxonRank: 'group',
      category: 'bird',
      icon: 'goose',
      aliases: ['goose', 'geese']
    },
    {
      id: 'canada_goose',
      label: 'Canada Goose',
      scientificName: 'Branta canadensis',
      taxonRank: 'species',
      category: 'bird',
      icon: 'goose',
      aliases: ['canada goose', 'canada geese', 'canadian goose', 'branta canadensis']
    },
    {
      id: 'duck',
      label: 'Duck',
      scientificName: null,
      taxonRank: 'group',
      category: 'bird',
      icon: 'duck',
      aliases: ['duck', 'ducks']
    },
    {
      id: 'mallard',
      label: 'Mallard',
      scientificName: 'Anas platyrhynchos',
      taxonRank: 'species',
      category: 'bird',
      icon: 'duck',
      aliases: ['mallard', 'mallards', 'mallard duck', 'anas platyrhynchos']
    },
    {
      id: 'wood_duck',
      label: 'Wood Duck',
      scientificName: 'Aix sponsa',
      taxonRank: 'species',
      category: 'bird',
      icon: 'duck',
      aliases: ['wood duck', 'wood ducks', 'aix sponsa']
    },
    {
      id: 'cormorant',
      label: 'Cormorant',
      scientificName: null,
      taxonRank: 'family',
      category: 'bird',
      icon: 'cormorant',
      aliases: ['cormorant', 'cormorants']
    },
    {
      id: 'double_crested_cormorant',
      label: 'Double-crested Cormorant',
      scientificName: 'Nannopterum auritum',
      taxonRank: 'species',
      category: 'bird',
      icon: 'cormorant',
      aliases: ['double-crested cormorant', 'double crested cormorant', 'nannopterum auritum', 'phalacrocorax auritus']
    },
    {
      id: 'kingfisher',
      label: 'Kingfisher',
      scientificName: null,
      taxonRank: 'family',
      category: 'bird',
      icon: 'kingfisher',
      aliases: ['kingfisher', 'kingfishers']
    },
    {
      id: 'belted_kingfisher',
      label: 'Belted Kingfisher',
      scientificName: 'Megaceryle alcyon',
      taxonRank: 'species',
      category: 'bird',
      icon: 'kingfisher',
      aliases: ['belted kingfisher', 'belted kingfishers', 'megaceryle alcyon']
    },
    {
      id: 'sandhill_crane',
      label: 'Sandhill Crane',
      scientificName: 'Antigone canadensis',
      taxonRank: 'species',
      category: 'bird',
      icon: 'crane',
      aliases: ['sandhill crane', 'sandhill cranes', 'antigone canadensis', 'grus canadensis']
    },
    {
      id: 'pelican',
      label: 'Pelican',
      scientificName: null,
      taxonRank: 'family',
      category: 'bird',
      icon: 'pelican',
      aliases: ['pelican', 'pelicans']
    },
    {
      id: 'american_white_pelican',
      label: 'American White Pelican',
      scientificName: 'Pelecanus erythrorhynchos',
      taxonRank: 'species',
      category: 'bird',
      icon: 'pelican',
      aliases: ['american white pelican', 'white pelican', 'pelecanus erythrorhynchos']
    },
    {
      id: 'wild_turkey',
      label: 'Wild Turkey',
      scientificName: 'Meleagris gallopavo',
      taxonRank: 'species',
      category: 'bird',
      icon: 'turkey',
      aliases: ['wild turkey', 'wild turkeys', 'turkey', 'meleagris gallopavo']
    },
    {
      id: 'shorebird',
      label: 'Shorebird',
      scientificName: null,
      taxonRank: 'order',
      category: 'bird',
      icon: 'shorebird',
      aliases: ['shorebird', 'shorebirds']
    },
    {
      id: 'turtle',
      label: 'Turtle',
      scientificName: null,
      taxonRank: 'order',
      category: 'reptile',
      icon: 'turtle',
      aliases: ['turtle', 'turtles']
    },
    {
      id: 'snapping_turtle',
      label: 'Snapping Turtle',
      scientificName: 'Chelydra serpentina',
      taxonRank: 'species',
      category: 'reptile',
      icon: 'turtle',
      aliases: ['snapping turtle', 'common snapping turtle', 'chelydra serpentina']
    },
    {
      id: 'box_turtle',
      label: 'Box Turtle',
      scientificName: 'Terrapene',
      taxonRank: 'genus',
      category: 'reptile',
      icon: 'turtle',
      aliases: ['box turtle', 'box turtles', 'terrapene']
    },
    {
      id: 'red_eared_slider',
      label: 'Red-eared Slider',
      scientificName: 'Trachemys scripta elegans',
      taxonRank: 'subspecies',
      category: 'reptile',
      icon: 'turtle',
      aliases: ['red-eared slider', 'red eared slider', 'trachemys scripta elegans']
    },
    {
      id: 'snake',
      label: 'Snake',
      scientificName: null,
      taxonRank: 'suborder',
      category: 'reptile',
      icon: 'snake',
      aliases: ['snake', 'snakes']
    },
    {
      id: 'water_snake',
      label: 'Water Snake',
      scientificName: 'Nerodia',
      taxonRank: 'genus',
      category: 'reptile',
      icon: 'snake',
      aliases: ['water snake', 'watersnake', 'water snakes', 'nerodia']
    },
    {
      id: 'frog',
      label: 'Frog',
      scientificName: null,
      taxonRank: 'order',
      category: 'amphibian',
      icon: 'frog',
      aliases: ['frog', 'frogs']
    },
    {
      id: 'muskrat',
      label: 'Muskrat',
      scientificName: 'Ondatra zibethicus',
      taxonRank: 'species',
      category: 'mammal',
      icon: 'muskrat',
      aliases: ['muskrat', 'muskrats', 'ondatra zibethicus']
    },
    {
      id: 'beaver',
      label: 'Beaver',
      scientificName: 'Castor canadensis',
      taxonRank: 'species',
      category: 'mammal',
      icon: 'beaver',
      aliases: ['beaver', 'beavers', 'american beaver', 'north american beaver', 'castor canadensis']
    },
    {
      id: 'deer',
      label: 'Deer',
      scientificName: null,
      taxonRank: 'family',
      category: 'mammal',
      icon: 'deer',
      aliases: ['deer']
    },
    {
      id: 'white_tailed_deer',
      label: 'White-tailed Deer',
      scientificName: 'Odocoileus virginianus',
      taxonRank: 'species',
      category: 'mammal',
      icon: 'deer',
      aliases: ['white-tailed deer', 'white tailed deer', 'whitetail deer', 'whitetail', 'odocoileus virginianus']
    },
    {
      id: 'coyote',
      label: 'Coyote',
      scientificName: 'Canis latrans',
      taxonRank: 'species',
      category: 'mammal',
      icon: 'fox',
      aliases: ['coyote', 'coyotes', 'canis latrans']
    },
    {
      id: 'fox',
      label: 'Fox',
      scientificName: null,
      taxonRank: 'family',
      category: 'mammal',
      icon: 'fox',
      aliases: ['fox', 'foxes']
    },
    {
      id: 'raccoon',
      label: 'Raccoon',
      scientificName: 'Procyon lotor',
      taxonRank: 'species',
      category: 'mammal',
      icon: 'raccoon',
      aliases: ['raccoon', 'raccoons', 'procyon lotor']
    },
    {
      id: 'squirrel',
      label: 'Squirrel',
      scientificName: null,
      taxonRank: 'family',
      category: 'mammal',
      icon: 'squirrel',
      aliases: ['squirrel', 'squirrels']
    },
    {
      id: 'rabbit',
      label: 'Rabbit',
      scientificName: null,
      taxonRank: 'family',
      category: 'mammal',
      icon: 'rabbit',
      aliases: ['rabbit', 'rabbits']
    },
    {
      id: 'river_otter',
      label: 'River Otter',
      scientificName: 'Lontra canadensis',
      taxonRank: 'species',
      category: 'mammal',
      icon: 'muskrat',
      aliases: ['river otter', 'north american river otter', 'lontra canadensis']
    }
  ];

  var DEFAULT_AREAS = [
    {
      id: 'gibson_lake',
      name: 'Gibson Lake',
      lat: 38.368,
      lon: -87.768,
      radiusMiles: 4.5,
      keywords: ['gibson lake', 'gibson generating'],
      isDefaultFallback: false
    },
    {
      id: 'cane_ridge',
      name: 'Cane Ridge',
      lat: 38.352,
      lon: -87.798,
      radiusMiles: 4.0,
      keywords: ['cane ridge'],
      isDefaultFallback: false
    },
    {
      id: 'snakey_point',
      name: 'Snakey Point',
      lat: 38.338,
      lon: -87.775,
      radiusMiles: 3.5,
      keywords: ['snakey point', 'snakey'],
      isDefaultFallback: false
    },
    {
      id: 'sugar_ridge',
      name: 'Sugar Ridge',
      lat: 38.365,
      lon: -87.225,
      radiusMiles: 5.5,
      keywords: ['sugar ridge'],
      isDefaultFallback: false
    },
    {
      id: 'neighborhood',
      name: 'Neighborhood',
      lat: null,
      lon: null,
      radiusMiles: 2.0,
      keywords: ['neighborhood', 'home', 'yard'],
      isDefaultFallback: false
    },
    {
      id: 'general',
      name: 'General Wildlife',
      lat: null,
      lon: null,
      radiusMiles: null,
      keywords: [],
      isDefaultFallback: true
    }
  ];

  var DEFAULT_SEASONAL_PROFILES = [
    {
      id: 'gibson_lake_winter',
      areaId: 'gibson_lake',
      name: 'Gibson Lake Winter Waterfowl & Eagles',
      startMonthDay: '11-15',
      endMonthDay: '03-15',
      markers: ['bald_eagle', 'goose', 'duck', 'cormorant', 'great_blue_heron', 'eagle', 'pelican', 'muskrat', 'vulture'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'gibson_lake_warm',
      areaId: 'gibson_lake',
      name: 'Gibson Lake Warm-Season Wetland',
      startMonthDay: '03-16',
      endMonthDay: '11-14',
      markers: ['great_blue_heron', 'great_egret', 'turtle', 'cormorant', 'bald_eagle', 'snake', 'duck', 'kingfisher', 'muskrat'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'cane_ridge_winter',
      areaId: 'cane_ridge',
      name: 'Cane Ridge Cool Season',
      startMonthDay: '11-01',
      endMonthDay: '03-31',
      markers: ['bald_eagle', 'duck', 'goose', 'vulture', 'deer', 'hawk', 'eagle', 'great_blue_heron', 'kingfisher'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'cane_ridge_warm',
      areaId: 'cane_ridge',
      name: 'Cane Ridge Marsh & Shore',
      startMonthDay: '04-01',
      endMonthDay: '10-31',
      markers: ['great_egret', 'great_blue_heron', 'turtle', 'duck', 'snake', 'shorebird', 'kingfisher', 'muskrat', 'vulture'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'snakey_point_herps',
      areaId: 'snakey_point',
      name: 'Snakey Point Warm Herps & Creek',
      startMonthDay: '04-01',
      endMonthDay: '10-15',
      markers: ['turtle', 'snake', 'frog', 'great_blue_heron', 'kingfisher', 'muskrat', 'vulture', 'deer', 'duck'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'snakey_point_cool',
      areaId: 'snakey_point',
      name: 'Snakey Point Cool Season',
      startMonthDay: '10-16',
      endMonthDay: '03-31',
      markers: ['deer', 'vulture', 'bald_eagle', 'hawk', 'duck', 'goose', 'kingfisher', 'muskrat', 'owl'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'sugar_ridge_warm',
      areaId: 'sugar_ridge',
      name: 'Sugar Ridge Upland & Ponds',
      startMonthDay: '04-01',
      endMonthDay: '10-31',
      markers: ['deer', 'wild_turkey', 'vulture', 'turtle', 'snake', 'box_turtle', 'red_tailed_hawk', 'great_blue_heron', 'raccoon'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'sugar_ridge_cool',
      areaId: 'sugar_ridge',
      name: 'Sugar Ridge Winter Woods',
      startMonthDay: '11-01',
      endMonthDay: '03-31',
      markers: ['deer', 'wild_turkey', 'red_tailed_hawk', 'vulture', 'bald_eagle', 'coyote', 'owl', 'squirrel', 'fox'],
      priority: 10,
      isFallback: false
    },
    {
      id: 'neighborhood_year',
      areaId: 'neighborhood',
      name: 'Neighborhood Year-Round',
      startMonthDay: '01-01',
      endMonthDay: '12-31',
      markers: ['deer', 'hawk', 'vulture', 'squirrel', 'rabbit', 'raccoon', 'turtle', 'snake', 'owl'],
      priority: 5,
      isFallback: false
    },
    {
      id: 'general_winter',
      areaId: 'general',
      name: 'General Wildlife Cool Season',
      startMonthDay: '11-15',
      endMonthDay: '03-15',
      markers: ['bald_eagle', 'vulture', 'deer', 'goose', 'duck', 'hawk', 'eagle', 'great_blue_heron', 'owl'],
      priority: 1,
      isFallback: true
    },
    {
      id: 'general_warm',
      areaId: 'general',
      name: 'General Wildlife Warm Season',
      startMonthDay: '03-16',
      endMonthDay: '11-14',
      markers: ['turtle', 'vulture', 'great_blue_heron', 'snake', 'deer', 'great_egret', 'duck', 'kingfisher', 'bald_eagle'],
      priority: 1,
      isFallback: true
    }
  ];

  var CATALOG_BY_ID = {};
  var NORMALIZED_KEY_INDEX = {};
  var SCIENTIFIC_NAME_INDEX = {};

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  (function buildCatalogIndices() {
    for (var i = 0; i < CATALOG.length; i++) {
      var entry = CATALOG[i];
      CATALOG_BY_ID[entry.id] = entry;

      var idKey = normalizeText(entry.id);
      if (idKey && !NORMALIZED_KEY_INDEX[idKey]) {
        NORMALIZED_KEY_INDEX[idKey] = entry;
      }
      var labelKey = normalizeText(entry.label);
      if (labelKey && !NORMALIZED_KEY_INDEX[labelKey]) {
        NORMALIZED_KEY_INDEX[labelKey] = entry;
      }
      if (Array.isArray(entry.aliases)) {
        for (var j = 0; j < entry.aliases.length; j++) {
          var aliasKey = normalizeText(entry.aliases[j]);
          if (aliasKey && !NORMALIZED_KEY_INDEX[aliasKey]) {
            NORMALIZED_KEY_INDEX[aliasKey] = entry;
          }
        }
      }
      if (entry.scientificName) {
        var sciKey = normalizeText(entry.scientificName);
        if (sciKey && !SCIENTIFIC_NAME_INDEX[sciKey]) {
          SCIENTIFIC_NAME_INDEX[sciKey] = entry;
        }
      }
    }
  })();

  function validCategory(cat) {
    var norm = String(cat || '').trim().toLowerCase();
    return VALID_WILDLIFE_CATEGORIES[norm] ? norm : null;
  }

  function categoryFallbackIcon(cat) {
    var norm = String(cat || '').trim().toLowerCase();
    if (norm === 'bird') return 'generic_bird';
    if (norm === 'reptile') return 'generic_reptile';
    if (norm === 'mammal') return 'generic_mammal';
    if (norm === 'amphibian') return 'generic_amphibian';
    return 'generic_wildlife';
  }

  function getMarkerSvg(iconKey, category) {
    if (iconKey && Object.prototype.hasOwnProperty.call(ICONS, iconKey)) {
      return ICONS[iconKey];
    }
    return ICONS[categoryFallbackIcon(category)];
  }

  function toCatalogIdentity(entry) {
    return {
      canonicalKey: entry.id,
      id: entry.id,
      label: entry.label,
      scientificName: entry.scientificName,
      taxonRank: entry.taxonRank,
      category: entry.category,
      icon: entry.icon,
      isCustom: false
    };
  }

  function iterateCustomMarkers(customMarkers) {
    var list = [];
    if (!customMarkers) return list;
    if (Array.isArray(customMarkers)) {
      for (var i = 0; i < customMarkers.length; i++) {
        if (customMarkers[i] && typeof customMarkers[i] === 'object') {
          list.push(customMarkers[i]);
        }
      }
      return list;
    }
    if (typeof customMarkers === 'object') {
      var keys = Object.keys(customMarkers);
      for (var k = 0; k < keys.length; k++) {
        var val = customMarkers[keys[k]];
        if (val && typeof val === 'object') {
          list.push(val);
        }
      }
    }
    return list;
  }

  function toCustomIdentity(marker, fallbackCategory, fallbackSci) {
    var label = String(marker.label || marker.id || '').trim();
    var id = String(marker.id || ('custom:' + slugify(label))).trim();
    var sci = marker.scientificName ? String(marker.scientificName).trim() : (fallbackSci || null);
    var cat = validCategory(marker.category) || validCategory(fallbackCategory) || 'other';
    return {
      canonicalKey: id,
      id: id,
      label: label,
      scientificName: sci || null,
      taxonRank: marker.taxonRank || (sci ? 'species' : 'unknown'),
      category: cat,
      icon: marker.icon || categoryFallbackIcon(cat),
      isCustom: true
    };
  }

  function findCustomMarkerById(id, customMarkers) {
    if (!id || !customMarkers) return null;
    if (!Array.isArray(customMarkers) && typeof customMarkers === 'object') {
      if (Object.prototype.hasOwnProperty.call(customMarkers, id) && customMarkers[id]) {
        return customMarkers[id];
      }
    }
    var list = iterateCustomMarkers(customMarkers);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function findCustomMarkerByText(normKey, customMarkers) {
    if (!normKey) return null;
    var list = iterateCustomMarkers(customMarkers);
    for (var i = 0; i < list.length; i++) {
      var cm = list[i];
      if (normalizeText(cm.id) === normKey || normalizeText(cm.label) === normKey) {
        return cm;
      }
      if (Array.isArray(cm.aliases)) {
        for (var j = 0; j < cm.aliases.length; j++) {
          if (normalizeText(cm.aliases[j]) === normKey) {
            return cm;
          }
        }
      }
    }
    return null;
  }

  function isGenericText(rawText) {
    var norm = normalizeText(rawText);
    return Boolean(REJECTED_GENERIC_KEYS[norm]);
  }

  function getMarkerById(id, customMarkers) {
    if (!id || typeof id !== 'string') return null;
    if (Object.prototype.hasOwnProperty.call(CATALOG_BY_ID, id)) {
      return CATALOG_BY_ID[id];
    }
    var custom = findCustomMarkerById(id, customMarkers);
    if (custom) {
      return toCustomIdentity(custom, null, null);
    }
    return null;
  }

  function searchCatalog(query, customMarkers) {
    var qNorm = normalizeText(query);
    var qRaw = String(query || '').trim().toLowerCase();
    var combined = [];
    var seen = {};

    for (var i = 0; i < CATALOG.length; i++) {
      combined.push(CATALOG[i]);
      seen[CATALOG[i].id] = true;
    }
    var customList = iterateCustomMarkers(customMarkers);
    for (var c = 0; c < customList.length; c++) {
      var cm = toCustomIdentity(customList[c], null, null);
      if (cm.id && !seen[cm.id]) {
        combined.push(cm);
        seen[cm.id] = true;
      }
    }

    if (!qNorm && !qRaw) {
      return combined.slice();
    }

    var scored = [];
    for (var k = 0; k < combined.length; k++) {
      var item = combined[k];
      var idNorm = normalizeText(item.id);
      var labelNorm = normalizeText(item.label);
      var sciNorm = normalizeText(item.scientificName || '');
      var catNorm = normalizeText(item.category || '');
      var score = 0;

      if (idNorm === qNorm || labelNorm === qNorm || (sciNorm && sciNorm === qNorm)) {
        score = 100;
      } else if (labelNorm.indexOf(qNorm) === 0 || (sciNorm && sciNorm.indexOf(qNorm) === 0)) {
        score = 80;
      } else if (
        labelNorm.indexOf(qNorm) !== -1 ||
        idNorm.indexOf(qNorm) !== -1 ||
        (sciNorm && sciNorm.indexOf(qNorm) !== -1) ||
        catNorm === qNorm
      ) {
        score = 50;
      } else if (Array.isArray(item.aliases)) {
        for (var a = 0; a < item.aliases.length; a++) {
          var aliasNorm = normalizeText(item.aliases[a]);
          if (aliasNorm === qNorm) {
            score = Math.max(score, 90);
          } else if (aliasNorm.indexOf(qNorm) === 0) {
            score = Math.max(score, 70);
          } else if (aliasNorm.indexOf(qNorm) !== -1) {
            score = Math.max(score, 40);
          }
        }
      }

      if (score > 0) {
        scored.push({ item: item, score: score, index: k });
      }
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    });

    return scored.map(function (entry) {
      return entry.item;
    });
  }

  function resolveByCommonOrSci(common, sci, cat, customMarkers) {
    var normCommon = normalizeText(common);
    var normSci = normalizeText(sci);

    if (common && isGenericText(common)) {
      return null;
    }

    // 1. Match normalized common against built-in catalog IDs, labels, and aliases
    if (normCommon && Object.prototype.hasOwnProperty.call(NORMALIZED_KEY_INDEX, normCommon)) {
      return toCatalogIdentity(NORMALIZED_KEY_INDEX[normCommon]);
    }

    // 2. Match normalized common against user-defined customMarkers
    if (normCommon) {
      var matchedCustom = findCustomMarkerByText(normCommon, customMarkers);
      if (matchedCustom) {
        return toCustomIdentity(matchedCustom, cat, sci);
      }
    }

    // 3. Match sci against built-in scientificName ONLY when common is empty (or already aligned above)
    if (!normCommon && normSci && !isGenericText(sci)) {
      if (Object.prototype.hasOwnProperty.call(SCIENTIFIC_NAME_INDEX, normSci)) {
        return toCatalogIdentity(SCIENTIFIC_NAME_INDEX[normSci]);
      }
    }

    // 4. Unrecognized wildlife name -> conservative custom identity
    var cleanLabel = common || (!isGenericText(sci) ? sci : '');
    if (!cleanLabel || isGenericText(cleanLabel)) {
      return null;
    }

    var slug = slugify(cleanLabel);
    if (!slug) {
      return null;
    }

    var validSci = sci && !isGenericText(sci) ? sci : null;
    var validCat = validCategory(cat) || 'other';
    var customId = 'custom:' + slug;

    var existingById = findCustomMarkerById(customId, customMarkers);
    if (existingById) {
      return toCustomIdentity(existingById, validCat, validSci);
    }

    return {
      canonicalKey: customId,
      id: customId,
      label: cleanLabel,
      scientificName: validSci,
      taxonRank: validSci ? 'species' : 'unknown',
      category: validCat,
      icon: categoryFallbackIcon(validCat),
      isCustom: true
    };
  }

  /**
   * Conservatively normalizes a wildlife name or observation-like object.
   * Never merges broad labels with specific species and never fabricates scientific names.
   */
  function normalizeWildlifeIdentity(input, customMarkers) {
    if (input === null || input === undefined) {
      return null;
    }

    if (typeof input === 'string') {
      var trimmed = input.trim();
      if (!trimmed || isGenericText(trimmed)) {
        return null;
      }
      return resolveByCommonOrSci(trimmed, '', '', customMarkers);
    }

    if (typeof input !== 'object') {
      return null;
    }

    var common = String(input.subjectCommonName || '').trim();
    var sci = String(input.subjectScientificName || '').trim();
    var cat = String(input.category || '').trim().toLowerCase();
    var quickMarkerId = String(input.quickMarkerId || '').trim();

    if (EXCLUDED_CATEGORIES[cat]) {
      return null;
    }

    if (quickMarkerId) {
      var quickBuiltIn = Object.prototype.hasOwnProperty.call(CATALOG_BY_ID, quickMarkerId)
        ? toCatalogIdentity(CATALOG_BY_ID[quickMarkerId])
        : null;
      var quickCustomRaw = !quickBuiltIn ? findCustomMarkerById(quickMarkerId, customMarkers) : null;
      var quickIdentity = quickBuiltIn || (quickCustomRaw ? toCustomIdentity(quickCustomRaw, cat, sci) : null);

      if (quickIdentity) {
        if (!common) {
          return quickIdentity;
        }
        if (isGenericText(common)) {
          return null;
        }
        var commonResolved = resolveByCommonOrSci(common, sci, cat, customMarkers);
        if (!commonResolved) {
          return null;
        }
        // User-edited subjectCommonName overrides quickMarkerId when they diverge
        return commonResolved.id === quickIdentity.id ? quickIdentity : commonResolved;
      }
    }

    return resolveByCommonOrSci(common, sci, cat, customMarkers);
  }

  function uniqueStringList(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    var seen = {};
    for (var i = 0; i < arr.length; i++) {
      var val = typeof arr[i] === 'string' ? arr[i].trim() : '';
      if (val && !seen[val]) {
        seen[val] = true;
        out.push(val);
      }
    }
    return out;
  }

  function cloneArea(area) {
    return {
      id: area.id,
      name: area.name,
      lat: typeof area.lat === 'number' && Number.isFinite(area.lat) ? area.lat : null,
      lon: typeof area.lon === 'number' && Number.isFinite(area.lon) ? area.lon : null,
      radiusMiles:
        typeof area.radiusMiles === 'number' && Number.isFinite(area.radiusMiles)
          ? area.radiusMiles
          : null,
      keywords: Array.isArray(area.keywords) ? area.keywords.slice() : [],
      isDefaultFallback: Boolean(area.isDefaultFallback)
    };
  }

  function cloneProfile(profile) {
    return {
      id: profile.id,
      areaId: profile.areaId || 'general',
      name: profile.name,
      startMonthDay: profile.startMonthDay,
      endMonthDay: profile.endMonthDay,
      markers: Array.isArray(profile.markers) ? profile.markers.slice() : [],
      priority: typeof profile.priority === 'number' && Number.isFinite(profile.priority) ? profile.priority : 1,
      isFallback: Boolean(profile.isFallback)
    };
  }

  function normalizeAreas(rawAreas) {
    var source = Array.isArray(rawAreas)
      ? rawAreas
      : rawAreas && typeof rawAreas === 'object'
        ? Object.keys(rawAreas).map(function (k) {
            return rawAreas[k];
          })
        : null;

    if (!source || source.length === 0) {
      return DEFAULT_AREAS.map(cloneArea);
    }

    var out = [];
    var seen = {};
    for (var i = 0; i < source.length; i++) {
      var a = source[i];
      if (!a || typeof a !== 'object') continue;
      var id = typeof a.id === 'string' && a.id.trim() ? a.id.trim() : slugify(a.name);
      var name = typeof a.name === 'string' && a.name.trim() ? a.name.trim() : id;
      if (!id || seen[id]) continue;
      seen[id] = true;
      out.push({
        id: id,
        name: name,
        lat: typeof a.lat === 'number' && Number.isFinite(a.lat) ? a.lat : null,
        lon: typeof a.lon === 'number' && Number.isFinite(a.lon) ? a.lon : null,
        radiusMiles:
          typeof a.radiusMiles === 'number' && Number.isFinite(a.radiusMiles) && a.radiusMiles > 0
            ? a.radiusMiles
            : null,
        keywords: uniqueStringList(a.keywords),
        isDefaultFallback: Boolean(a.isDefaultFallback)
      });
    }

    return out.length > 0 ? out : DEFAULT_AREAS.map(cloneArea);
  }

  function isValidMonthDay(val) {
    return typeof val === 'string' && /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(val.trim());
  }

  function normalizeSeasonalProfiles(rawProfiles) {
    var source = Array.isArray(rawProfiles)
      ? rawProfiles
      : rawProfiles && typeof rawProfiles === 'object'
        ? Object.keys(rawProfiles).map(function (k) {
            return rawProfiles[k];
          })
        : null;

    if (!source || source.length === 0) {
      return DEFAULT_SEASONAL_PROFILES.map(cloneProfile);
    }

    var out = [];
    var seen = {};
    for (var i = 0; i < source.length; i++) {
      var p = source[i];
      if (!p || typeof p !== 'object') continue;
      var id = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : slugify(p.name);
      var name = typeof p.name === 'string' && p.name.trim() ? p.name.trim() : id;
      if (!id || seen[id]) continue;
      seen[id] = true;
      out.push({
        id: id,
        areaId: typeof p.areaId === 'string' && p.areaId.trim() ? p.areaId.trim() : 'general',
        name: name,
        startMonthDay: isValidMonthDay(p.startMonthDay) ? p.startMonthDay.trim() : '01-01',
        endMonthDay: isValidMonthDay(p.endMonthDay) ? p.endMonthDay.trim() : '12-31',
        markers: uniqueStringList(p.markers),
        priority: typeof p.priority === 'number' && Number.isFinite(p.priority) ? p.priority : 1,
        isFallback: Boolean(p.isFallback)
      });
    }

    return out.length > 0 ? out : DEFAULT_SEASONAL_PROFILES.map(cloneProfile);
  }

  function normalizeCustomMarkersMap(rawCustom) {
    var out = {};
    if (!rawCustom || typeof rawCustom !== 'object') return out;

    var list = iterateCustomMarkers(rawCustom);
    for (var i = 0; i < list.length; i++) {
      var cm = list[i];
      var label = typeof cm.label === 'string' ? cm.label.trim() : '';
      var id = typeof cm.id === 'string' && cm.id.trim() ? cm.id.trim() : (label ? 'custom:' + slugify(label) : '');
      if (!id || !label) continue;
      var sci = typeof cm.scientificName === 'string' && cm.scientificName.trim() ? cm.scientificName.trim() : null;
      var cat = validCategory(cm.category) || 'other';
      out[id] = {
        id: id,
        label: label,
        scientificName: sci,
        taxonRank: typeof cm.taxonRank === 'string' && cm.taxonRank.trim() ? cm.taxonRank.trim() : (sci ? 'species' : 'unknown'),
        category: cat,
        icon: typeof cm.icon === 'string' && cm.icon.trim() ? cm.icon.trim() : categoryFallbackIcon(cat),
        aliases: uniqueStringList(cm.aliases)
      };
    }
    return out;
  }

  function createDefaultConfig() {
    return {
      id: 'default',
      schemaVersion: 1,
      enabled: true,
      hapticsEnabled: true,
      mode: 'adaptive',
      buttonCount: 6,
      selectedAreaId: 'auto',
      manualProfileId: '',
      fallbackProfileId: '',
      lookbackDays: 30,
      encounterWindowMinutes: 10,
      encounterDistanceMiles: 0.25,
      pinnedIds: [],
      excludedIds: [],
      manualIds: DEFAULT_MANUAL_IDS.slice(),
      customMarkers: {},
      areas: DEFAULT_AREAS.map(cloneArea),
      seasonalProfiles: DEFAULT_SEASONAL_PROFILES.map(cloneProfile),
      lastSlotIds: [],
      updatedAt: 0
    };
  }

  function normalizeConfig(raw) {
    var defaults = createDefaultConfig();
    if (!raw || typeof raw !== 'object') {
      return defaults;
    }

    var buttonCountNum = Number(raw.buttonCount);
    var buttonCount = Number.isFinite(buttonCountNum)
      ? Math.min(MAX_BUTTON_COUNT, Math.max(1, Math.round(buttonCountNum)))
      : defaults.buttonCount;

    var lookbackNum = Number(raw.lookbackDays);
    var lookbackDays = Number.isFinite(lookbackNum) && VALID_LOOKBACK_DAYS[lookbackNum]
      ? lookbackNum
      : defaults.lookbackDays;

    var windowNum = Number(raw.encounterWindowMinutes);
    var encounterWindowMinutes = Number.isFinite(windowNum) && windowNum > 0
      ? Math.min(240, Math.max(1, windowNum))
      : defaults.encounterWindowMinutes;

    var distNum = Number(raw.encounterDistanceMiles);
    var encounterDistanceMiles = Number.isFinite(distNum) && distNum > 0
      ? Math.min(50, Math.max(0.01, distNum))
      : defaults.encounterDistanceMiles;

    var updatedNum = Number(raw.updatedAt);

    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : defaults.id,
      schemaVersion:
        Number.isFinite(Number(raw.schemaVersion)) && Number(raw.schemaVersion) > 0
          ? Math.trunc(Number(raw.schemaVersion))
          : defaults.schemaVersion,
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
      hapticsEnabled: typeof raw.hapticsEnabled === 'boolean' ? raw.hapticsEnabled : defaults.hapticsEnabled,
      mode: typeof raw.mode === 'string' && VALID_MODES[raw.mode] ? raw.mode : defaults.mode,
      buttonCount: buttonCount,
      selectedAreaId:
        typeof raw.selectedAreaId === 'string' && raw.selectedAreaId.trim()
          ? raw.selectedAreaId.trim()
          : defaults.selectedAreaId,
      manualProfileId:
        typeof raw.manualProfileId === 'string' ? raw.manualProfileId.trim() : defaults.manualProfileId,
      fallbackProfileId:
        typeof raw.fallbackProfileId === 'string' ? raw.fallbackProfileId.trim() : defaults.fallbackProfileId,
      lookbackDays: lookbackDays,
      encounterWindowMinutes: encounterWindowMinutes,
      encounterDistanceMiles: encounterDistanceMiles,
      pinnedIds: uniqueStringList(raw.pinnedIds),
      excludedIds: uniqueStringList(raw.excludedIds),
      manualIds: Array.isArray(raw.manualIds) ? uniqueStringList(raw.manualIds) : defaults.manualIds,
      customMarkers: normalizeCustomMarkersMap(raw.customMarkers),
      areas: normalizeAreas(raw.areas),
      seasonalProfiles: normalizeSeasonalProfiles(raw.seasonalProfiles),
      lastSlotIds: uniqueStringList(raw.lastSlotIds),
      updatedAt: Number.isFinite(updatedNum) && updatedNum >= 0 ? updatedNum : defaults.updatedAt
    };
  }

  return {
    MODULE_VERSION: MODULE_VERSION,
    DEFAULT_BUTTON_COUNT: DEFAULT_BUTTON_COUNT,
    MAX_BUTTON_COUNT: MAX_BUTTON_COUNT,
    CATALOG: CATALOG,
    CATALOG_BY_ID: CATALOG_BY_ID,
    ICONS: ICONS,
    DEFAULT_AREAS: DEFAULT_AREAS,
    DEFAULT_SEASONAL_PROFILES: DEFAULT_SEASONAL_PROFILES,
    GENERAL_FALLBACK_MARKERS: GENERAL_FALLBACK_MARKERS,
    getMarkerSvg: getMarkerSvg,
    getMarkerById: getMarkerById,
    searchCatalog: searchCatalog,
    normalizeWildlifeIdentity: normalizeWildlifeIdentity,
    createDefaultConfig: createDefaultConfig,
    normalizeConfig: normalizeConfig
  };
});
