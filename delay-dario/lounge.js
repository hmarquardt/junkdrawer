/*
 * DELAY DARIO — lounge.js
 * A dark satirical political-tech arcade artifact.
 *
 * The target is a stylised caricature of Dario Amodei rendered as a cold
 * scanning-target portrait: obsidian and cyan duotone, wire rings and wedge
 * dividers laid over the face. Nothing graphic, nothing injured — the satire is
 * that the policy debate has a face, and the board is that face.
 *
 * Everything is procedural. No external assets, no licenses to chase.
 *
 * Exposes window.DelayDarioLounge = { Model, build }
 */
window.DelayDarioLounge = (function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Target model
   *
   * Regulation steel-tip proportions as fractions of the scoring radius, so
   * the painted board and the hit-testing share one set of numbers.
   * ------------------------------------------------------------------ */

  /* Even indices are the open frontier, odd indices are the gatekeeping bloc,
   * so the board alternates cold and red all the way round. Accelerationism
   * sits on the right, Regulatory Capture on the left. */
  var WEDGES = [
    { name: 'Open Weights', value: 25, sign: 1 },
    { name: 'Safety Theater', value: -18, sign: -1 },
    { name: 'Compute Abundance', value: 18, sign: 1 },
    { name: 'Closed Models', value: -18, sign: -1 },
    { name: 'Accelerationism', value: 25, sign: 1 },
    { name: 'Compute Caps', value: -25, sign: -1 },
    { name: 'Open Research', value: 18, sign: 1 },
    { name: 'Policy Delay', value: -15, sign: -1 },
    { name: 'Interoperability', value: 15, sign: 1 },
    { name: 'Frontier Control', value: -15, sign: -1 },
    { name: 'Regulatory Capture', value: -25, sign: -1 },
    { name: 'Public Benchmarks', value: 15, sign: 1 }
  ];

  var BAND = {
    BULL: 0.0374,
    OUTER_BULL: 0.0935,
    TREBLE_IN: 0.582,
    TREBLE_OUT: 0.629,
    DOUBLE_IN: 0.953,
    DOUBLE_OUT: 1.0
  };

  var R = 0.40;          // scoring radius in metres
  var CENTER_Y = 1.62;   // bull height
  var FACE_Z = 0.332;    // the board is mounted proud of the monolith face

  var BULL_VALUE = 50;          // the crown sigil on the forehead
  var OUTER_BULL_VALUE = 15;

  var TAU = Math.PI * 2;
  var STEP = TAU / WEDGES.length;

  function wedgeIndexAt(dx, dy) {
    var a = Math.atan2(dx, dy);        // 0 at 12 o'clock, increasing clockwise
    if (a < 0) a += TAU;
    return Math.min(WEDGES.length - 1, Math.floor(a / STEP));
  }

  function angleOfWedge(i) { return (i + 0.5) * STEP; }

  function pointFor(i, r) {
    var a = angleOfWedge(i);
    var rad = (r === undefined ? 0.35 : r) * R;
    return { x: Math.sin(a) * rad, y: Math.cos(a) * rad };
  }

  function evaluate(dx, dy) {
    var r = Math.sqrt(dx * dx + dy * dy) / R;
    if (r > BAND.DOUBLE_OUT) {
      return {
        inBoard: false, band: 'miss', name: 'Off target', wedge: -1,
        wedgeValue: 0, multiplier: 0, value: 0, text: 'Off target'
      };
    }
    if (r >= BAND.OUTER_BULL) {
      var idx = wedgeIndexAt(dx, dy);
      var w = WEDGES[idx];
      var band, mult;
      if (r >= BAND.DOUBLE_IN) { band = 'double'; mult = 2; }
      else if (r >= BAND.TREBLE_OUT) { band = 'single'; mult = 1; }
      else if (r >= BAND.TREBLE_IN) { band = 'treble'; mult = 3; }
      else { band = 'single'; mult = 1; }
      return {
        inBoard: true, band: band, name: w.name, wedge: idx,
        wedgeValue: w.value, multiplier: mult, value: w.value * mult,
        text: w.name + (mult > 1 ? ' ×' + mult : '')
      };
    }
    if (r >= BAND.BULL) {
      return {
        inBoard: true, band: 'outer bull', name: 'Frontier Pass', wedge: -1,
        wedgeValue: OUTER_BULL_VALUE, multiplier: 1, value: OUTER_BULL_VALUE,
        text: 'Frontier Pass'
      };
    }
    return {
      inBoard: true, band: 'bull', name: 'Man of the Year', wedge: -1,
      wedgeValue: BULL_VALUE, multiplier: 1, value: BULL_VALUE,
      text: 'Man of the Year'
    };
  }

  var Model = {
    WEDGES: WEDGES, BAND: BAND, R: R, CENTER_Y: CENTER_Y, FACE_Z: FACE_Z,
    BULL_VALUE: BULL_VALUE, OUTER_BULL_VALUE: OUTER_BULL_VALUE,
    TAU: TAU, STEP: STEP,
    wedgeIndexAt: wedgeIndexAt, angleOfWedge: angleOfWedge,
    pointFor: pointFor, evaluate: evaluate
  };

  /* ------------------------------------------------------------------ *
   * Deterministic helpers
   * ------------------------------------------------------------------ */
  function rng(seed) {
    var s = seed || 1;
    return function () {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  }

  function canvas2d(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function tex(THREE, canvas, opts) {
    var t = new THREE.CanvasTexture(canvas);
    opts = opts || {};
    t.wrapS = opts.wrapS || THREE.ClampToEdgeWrapping;
    t.wrapT = opts.wrapT || THREE.ClampToEdgeWrapping;
    if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
    if (THREE.SRGBColorSpace !== undefined) {
      t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    }
    t.anisotropy = opts.aniso || 8;
    t.needsUpdate = true;
    return t;
  }

  /* ------------------------------------------------------------------ *
   * The portrait
   *
   * The board face is the approved key-art portrait, derived from licensed
   * photography (see delay-dario/art/CREDITS.md) and shipped as one pre-graded
   * plate. It is drawn as-is: the duotone pipeline it replaces flattened the
   * likeness, and the plate already carries the cold key light and crimson rim
   * the art direction calls for.
   * ------------------------------------------------------------------ */
  /* The plate ships as a data URI (delay-dario/portrait-board.js) so drawing it
   * into the texture canvas never taints it: file:// pages cannot upload a
   * tainted canvas to WebGL. */
  var PORTRAIT_SRC = (typeof window !== 'undefined' && window.DD_PORTRAIT_SRC) || '';
  var PORTRAIT_SCALE = 1.06;    // fills the policy ring the way the approved mockup does
  var PORTRAIT_SHIFT = 0.075;   // drops the crown sigil onto the brow, not the nose
  var boardMarkers = [];
  var faceUsesPortrait = false;
  var portraitImg = null;
  var portraitQueue = [];
  var portraitRequested = false;

  function loadPortrait(cb) {
    if (portraitImg) { if (cb) cb(); return; }
    if (!PORTRAIT_SRC) return;
    if (cb) portraitQueue.push(cb);
    if (portraitRequested) return;
    portraitRequested = true;
    var im = new Image();
    im.onload = function () {
      portraitImg = im;
      var q = portraitQueue.slice();
      portraitQueue.length = 0;
      q.forEach(function (fn) { fn(); });
    };
    im.onerror = function () { portraitQueue.length = 0; };
    im.src = PORTRAIT_SRC;
  }

  /* ------------------------------------------------------------------ *
   * Calypso's monitor feed
   *
   * One generated photograph (delay-dario/calypso-portrait.jpg), shipped as a
   * data URI in calypso-portrait.js for the same reason the board portrait is:
   * a file:// page cannot upload a tainted canvas to WebGL.
   * ------------------------------------------------------------------ */
  var CALYPSO_SRC = (typeof window !== 'undefined' && window.DD_CALYPSO_SRC) || '';
  var calypsoImg = null;
  var calypsoQueue = [];
  var calypsoAsking = false;

  function loadCalypso(cb) {
    if (calypsoImg) { if (cb) cb(); return; }
    if (!CALYPSO_SRC) return;
    if (cb) calypsoQueue.push(cb);
    if (calypsoAsking) return;
    calypsoAsking = true;
    var im = new Image();
    im.onload = function () {
      calypsoImg = im;
      var q = calypsoQueue.slice();
      calypsoQueue.length = 0;
      q.forEach(function (fn) { fn(); });
    };
    im.onerror = function () { calypsoQueue.length = 0; };
    im.src = CALYPSO_SRC;
  }

  /* Greedy wrap for the advisory line, capped at two lines. */
  function wrapText(g, text, maxW, maxLines) {
    var words = String(text).split(/\s+/);
    var lines = [], line = '';
    words.forEach(function (word) {
      var next = line ? line + ' ' + word : word;
      if (line && g.measureText(next).width > maxW) { lines.push(line); line = word; }
      else line = next;
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/[\s,;:]+$/, '') + '…';
    }
    return lines;
  }

  function calypsoFeedCanvas(img, caption, scale, target) {
    var W = 640, H = 456, PHOTO = 312;
    var c = target || canvas2d(W, H), g = c.getContext('2d');
    g.setTransform(scale || 1, 0, 0, scale || 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#05080c';
    g.fillRect(0, 0, W, H);

    if (img && img.width) {
      var s = Math.max(W / img.width, PHOTO / img.height);
      var dw = img.width * s, dh = img.height * s;
      g.drawImage(img, (W - dw) / 2, (PHOTO - dh) * 0.42, dw, dh);
    } else {
      g.fillStyle = '#0a1016';
      g.fillRect(0, 0, W, PHOTO);
    }

    // grade the lower half of the frame so the chrome stays legible
    var gr = g.createLinearGradient(0, PHOTO * 0.5, 0, PHOTO);
    gr.addColorStop(0, 'rgba(4,7,10,0)');
    gr.addColorStop(1, 'rgba(4,7,10,0.90)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, PHOTO);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (var y = 0; y < PHOTO; y += 3) g.fillRect(0, y, W, 1);

    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(159,242,255,0.92)';
    g.font = 'bold 15px ui-monospace, "SF Mono", Menlo, monospace';
    g.fillText('CAM 04', 40, 26);
    g.textAlign = 'right';
    g.fillText('LIVE FEED', W - 16, 26);
    g.textAlign = 'left';

    // ident band
    g.fillStyle = 'rgba(4,7,10,0.96)';
    g.fillRect(0, PHOTO, W, H - PHOTO);
    g.fillStyle = '#63e2ff';
    g.fillRect(0, PHOTO, W, 3);
    g.fillStyle = 'rgba(232,250,255,0.98)';
    g.font = 'bold 25px "Helvetica Neue", Arial, sans-serif';
    g.fillText('CALYPSO — CHIEF EQUINE ADVISOR', 22, PHOTO + 36);

    // the advisory line
    g.fillStyle = 'rgba(198,240,255,0.95)';
    g.font = 'bold 21px ui-monospace, "SF Mono", Menlo, monospace';
    var lines = wrapText(g, caption || '', W - 44, 2);
    lines.forEach(function (ln, i) { g.fillText(ln, 22, PHOTO + 74 + i * 28); });

    // a thin tail so the captions always look like a lower third
    g.fillStyle = 'rgba(255,90,110,0.9)';
    g.fillRect(22, H - 18, 54, 3);
    return c;
  }

  /* Laid down first so every ring, wedge and label stays on top of the face. */
  function paintPortrait(g, S) {
    if (!portraitImg) {
      g.fillStyle = '#05080c';
      g.fillRect(0, 0, S, S);
      return false;
    }
    g.save();
    g.translate(S / 2, S / 2 + S * PORTRAIT_SHIFT);
    g.scale(PORTRAIT_SCALE, PORTRAIT_SCALE);
    g.drawImage(portraitImg, -S / 2, -S / 2, S, S);
    g.restore();
    return true;
  }

  /* ------------------------------------------------------------------ *
   * The board face: portrait + targeting overlay + policy ring
   * ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ *
   * Award branding plate
   *
   * The portrait is the tournament's brand, not its target. It hangs beside
   * the board as the award medallion: same plate the title screen and the
   * social card use, mounted where a dart cannot reach it.
   * ------------------------------------------------------------------ */
  function brandingCanvas(S, target) {
    var c = target || canvas2d(S, S), g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#04070a';
    g.fillRect(0, 0, S, S);

    if (portraitImg) {
      var s = Math.max(S / portraitImg.width, S / portraitImg.height);
      var w = portraitImg.width * s, h = portraitImg.height * s;
      g.drawImage(portraitImg, (S - w) / 2, (S - h) * 0.44, w, h);
    }

    // cold/warm wash so the plate sits inside the room's grade
    var wash = g.createLinearGradient(0, 0, S * 0.9, S);
    wash.addColorStop(0, 'rgba(10,44,64,0.30)');
    wash.addColorStop(0.55, 'rgba(4,8,12,0.12)');
    wash.addColorStop(1, 'rgba(70,10,18,0.34)');
    g.fillStyle = wash;
    g.fillRect(0, 0, S, S);

    // caption band
    var band = S * 0.20;
    var grd = g.createLinearGradient(0, S - band * 1.6, 0, S);
    grd.addColorStop(0, 'rgba(4,7,10,0)');
    grd.addColorStop(0.55, 'rgba(4,7,10,0.86)');
    grd.addColorStop(1, 'rgba(4,7,10,0.97)');
    g.fillStyle = grd;
    g.fillRect(0, S - band * 1.6, S, band * 1.6);

    g.fillStyle = 'rgba(0,0,0,0.14)';
    for (var y = 0; y < S; y += 3) g.fillRect(0, y, S, 1);

    g.strokeStyle = 'rgba(120,225,255,0.30)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, S - 2, S - 2);
    g.fillStyle = 'rgba(255,60,80,0.92)';
    g.fillRect(1, 1, 6, S - 2);

    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(255,96,114,0.95)';
    g.font = 'bold ' + Math.round(S * 0.030) + 'px ui-monospace, Menlo, monospace';
    g.fillText('PERSON OF THE YEAR', S * 0.07, S - band * 0.62);
    g.fillStyle = 'rgba(232,250,255,0.96)';
    g.font = 'bold ' + Math.round(S * 0.040) + 'px "Helvetica Neue", Arial, sans-serif';
    g.fillText('MMXXVI', S * 0.07, S - band * 0.20);
    return c;
  }

  /* ------------------------------------------------------------------ *
   * Policy symbols
   *
   * The scoring target is a policy board: twelve positions, each with its own
   * symbol, plus the award seal in the bull. The portrait is branding, not a
   * thing to throw at, so nothing here draws a face.
   * ------------------------------------------------------------------ */
  function drawPolicySymbol(g, i, x, y, s, color) {
    g.save();
    g.translate(x, y);
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = Math.max(2, s * 0.15);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();

    switch (i) {
      case 0:   // Open Weights — padlock, shackle open
        g.strokeRect(-s * 0.55, -s * 0.10, s * 1.10, s * 0.85);
        g.beginPath();
        g.arc(s * 0.22, -s * 0.22, s * 0.34, Math.PI, Math.PI * 1.95);
        g.stroke();
        break;
      case 1:   // Safety Theater — mask
        g.beginPath();
        g.ellipse(0, 0, s * 0.62, s * 0.52, 0, 0, TAU);
        g.stroke();
        g.beginPath();
        g.arc(-s * 0.24, -s * 0.05, s * 0.09, 0, TAU);
        g.arc(s * 0.24, -s * 0.05, s * 0.09, 0, TAU);
        g.fill();
        g.beginPath();
        g.arc(0, s * 0.10, s * 0.26, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
        break;
      case 2:   // Compute Abundance — rising bars
        [-0.45, 0, 0.45].forEach(function (dx, k) {
          var h = s * (0.30 + k * 0.28);
          g.fillRect(dx * s - s * 0.11, s * 0.55 - h, s * 0.22, h);
        });
        break;
      case 3:   // Closed Models — padlock, shut
        g.strokeRect(-s * 0.55, -s * 0.02, s * 1.10, s * 0.80);
        g.beginPath();
        g.arc(0, -s * 0.18, s * 0.34, Math.PI, TAU);
        g.stroke();
        break;
      case 4:   // Accelerationism — double chevron
        g.beginPath();
        g.moveTo(-s * 0.55, s * 0.34); g.lineTo(0, -s * 0.30); g.lineTo(s * 0.55, s * 0.34);
        g.moveTo(-s * 0.55, -s * 0.10); g.lineTo(0, -s * 0.74); g.lineTo(s * 0.55, -s * 0.10);
        g.stroke();
        break;
      case 5:   // Compute Caps — ceiling with a capped arrow
        g.beginPath();
        g.moveTo(-s * 0.62, -s * 0.52); g.lineTo(s * 0.62, -s * 0.52);
        g.stroke();
        g.beginPath();
        g.moveTo(0, s * 0.55); g.lineTo(0, -s * 0.22);
        g.moveTo(-s * 0.24, -s * 0.02); g.lineTo(0, -s * 0.30); g.lineTo(s * 0.24, -s * 0.02);
        g.stroke();
        break;
      case 6:   // Open Research — open book
        g.beginPath();
        g.moveTo(0, s * 0.44);
        g.lineTo(0, -s * 0.36);
        g.moveTo(0, -s * 0.36);
        g.bezierCurveTo(-s * 0.34, -s * 0.52, -s * 0.58, -s * 0.40, -s * 0.64, -s * 0.30);
        g.lineTo(-s * 0.64, s * 0.36);
        g.bezierCurveTo(-s * 0.42, s * 0.26, -s * 0.20, s * 0.28, 0, s * 0.44);
        g.moveTo(0, -s * 0.36);
        g.bezierCurveTo(s * 0.34, -s * 0.52, s * 0.58, -s * 0.40, s * 0.64, -s * 0.30);
        g.lineTo(s * 0.64, s * 0.36);
        g.bezierCurveTo(s * 0.42, s * 0.26, s * 0.20, s * 0.28, 0, s * 0.44);
        g.stroke();
        break;
      case 7:   // Policy Delay — hourglass
        g.beginPath();
        g.moveTo(-s * 0.42, -s * 0.52); g.lineTo(s * 0.42, -s * 0.52);
        g.lineTo(-s * 0.42, s * 0.52); g.lineTo(s * 0.42, s * 0.52);
        g.closePath();
        g.stroke();
        g.beginPath();
        g.moveTo(-s * 0.26, s * 0.36); g.lineTo(0, s * 0.02); g.lineTo(s * 0.26, s * 0.36);
        g.fill();
        break;
      case 8:   // Interoperability — linked rings
        g.beginPath();
        g.arc(-s * 0.26, 0, s * 0.36, 0, TAU);
        g.stroke();
        g.beginPath();
        g.arc(s * 0.26, 0, s * 0.36, 0, TAU);
        g.stroke();
        break;
      case 9:   // Frontier Control — barred gate
        [-0.42, 0, 0.42].forEach(function (dx) {
          g.beginPath();
          g.moveTo(dx * s, -s * 0.50);
          g.lineTo(dx * s, s * 0.50);
          g.stroke();
        });
        g.beginPath();
        g.moveTo(-s * 0.62, s * 0.06); g.lineTo(s * 0.62, s * 0.06);
        g.stroke();
        break;
      case 10:  // Regulatory Capture — hook closing on a box
        g.strokeRect(-s * 0.16, -s * 0.06, s * 0.62, s * 0.58);
        g.beginPath();
        g.moveTo(-s * 0.60, -s * 0.56);
        g.lineTo(-s * 0.60, -s * 0.10);
        g.arc(-s * 0.40, -s * 0.10, s * 0.20, Math.PI, 0);
        g.lineTo(-s * 0.20, s * 0.10);
        g.stroke();
        break;
      default:  // Public Benchmarks — ruler
        g.strokeRect(-s * 0.62, -s * 0.20, s * 1.24, s * 0.40);
        [-0.34, -0.02, 0.30].forEach(function (dx) {
          g.beginPath();
          g.moveTo(dx * s, -s * 0.20);
          g.lineTo(dx * s, s * 0.02);
          g.stroke();
        });
        break;
    }
    g.restore();
  }
  function boardFaceCanvas(S, target) {
    var c = target || canvas2d(S, S), g = c.getContext('2d');
    var C = S / 2, Rp = C;

    g.clearRect(0, 0, S, S);
    faceUsesPortrait = false;

    /* The target is a manufactured policy board, not a face. Cold obsidian
     * base with a faint instrument grid, so the only thing with features on
     * this disc is the twelve policy positions themselves. */
    var base = g.createRadialGradient(C, C * 0.86, S * 0.04, C, C, Rp);
    base.addColorStop(0, '#0b141b');
    base.addColorStop(0.55, '#070d13');
    base.addColorStop(1, '#03060a');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);

    g.strokeStyle = 'rgba(120,200,230,0.055)';
    g.lineWidth = 1;
    for (var gx = 0; gx <= S; gx += S / 64) {
      g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, S); g.stroke();
      g.beginPath(); g.moveTo(0, gx); g.lineTo(S, gx); g.stroke();
    }

    /* red threat-light raking across the frame */
    var rake = g.createLinearGradient(0, 0, S, S * 0.62);
    rake.addColorStop(0, 'rgba(255,40,60,0)');
    rake.addColorStop(0.62, 'rgba(255,40,60,0)');
    rake.addColorStop(0.86, 'rgba(255,38,58,0.18)');
    rake.addColorStop(1, 'rgba(255,38,58,0.02)');
    g.fillStyle = rake;
    g.fillRect(0, 0, S, S);

    /* --- band tints -------------------------------------------------- */
    function bandArc(i, innerF, outerF, fill) {
      var a0 = -Math.PI / 2 + i * STEP;
      g.beginPath();
      g.arc(C, C, outerF * Rp, a0, a0 + STEP);
      g.arc(C, C, innerF * Rp, a0 + STEP, a0, true);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    }

    /* a darker ring bed outside the face so the policy band reads as a band */
    g.save();
    g.beginPath();
    g.arc(C, C, Rp, 0, TAU);
    g.arc(C, C, BAND.TREBLE_IN * Rp, 0, TAU, true);
    g.fillStyle = 'rgba(4,10,16,0.42)';
    g.fill();
    g.restore();

    for (var i = 0; i < WEDGES.length; i++) {
      var good = WEDGES[i].sign > 0;
      var tint = good ? 'rgba(80,226,255,' : 'rgba(255,44,64,';
      bandArc(i, BAND.OUTER_BULL, BAND.TREBLE_IN, tint + '0.045)');
      bandArc(i, BAND.TREBLE_IN, BAND.TREBLE_OUT, tint + '0.20)');
      bandArc(i, BAND.TREBLE_OUT, BAND.DOUBLE_IN, tint + '0.15)');
      bandArc(i, BAND.DOUBLE_IN, BAND.DOUBLE_OUT, tint + '0.28)');
    }

    /* --- radar rings + crosshair ------------------------------------ */
    g.strokeStyle = 'rgba(120,232,255,0.10)';
    g.lineWidth = 1.6;
    for (var rr = 0.18; rr < 1.0; rr += 0.082) {
      g.beginPath();
      g.arc(C, C, rr * Rp, 0, TAU);
      g.stroke();
    }

    g.strokeStyle = 'rgba(150,240,255,0.24)';
    g.lineWidth = 2.4;
    [0, Math.PI / 2, Math.PI, Math.PI * 1.5].forEach(function (a) {
      g.beginPath();
      g.moveTo(C + Math.cos(a) * BAND.OUTER_BULL * Rp * 1.05, C + Math.sin(a) * BAND.OUTER_BULL * Rp * 1.05);
      g.lineTo(C + Math.cos(a) * Rp * 0.995, C + Math.sin(a) * Rp * 0.995);
      g.stroke();
    });

    /* --- wedge dividers --------------------------------------------- */
    for (var s = 0; s < WEDGES.length; s++) {
      var ang = -Math.PI / 2 + s * STEP;
      g.strokeStyle = 'rgba(190,245,255,0.30)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(C + Math.cos(ang) * BAND.OUTER_BULL * Rp, C + Math.sin(ang) * BAND.OUTER_BULL * Rp);
      g.lineTo(C + Math.cos(ang) * Rp, C + Math.sin(ang) * Rp);
      g.stroke();
    }

    /* --- ring wires (painted; real geometry sits on top) ------------ */
    [[BAND.DOUBLE_OUT, 'rgba(190,245,255,0.55)'], [BAND.DOUBLE_IN, 'rgba(190,245,255,0.35)'],
     [BAND.TREBLE_OUT, 'rgba(190,245,255,0.35)'], [BAND.TREBLE_IN, 'rgba(190,245,255,0.35)'],
     [BAND.OUTER_BULL, 'rgba(255,60,80,0.75)'], [BAND.BULL, 'rgba(255,60,80,0.9)']
    ].forEach(function (ring) {
      g.strokeStyle = ring[1];
      g.lineWidth = 3;
      g.beginPath();
      g.arc(C, C, ring[0] * Rp, 0, TAU);
      g.stroke();
    });

    /* --- bull: the crown sigil on the brow -------------------------- */
    g.fillStyle = 'rgba(255,44,64,0.18)';
    g.beginPath(); g.arc(C, C, BAND.BULL * Rp * 2.1, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,70,90,0.95)';
    g.beginPath(); g.arc(C, C, BAND.BULL * Rp * 0.82, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,240,244,0.9)';
    g.lineWidth = 3;
    g.beginPath(); g.arc(C, C, BAND.BULL * Rp * 1.55, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,120,140,0.85)';
    g.lineWidth = 4;
    for (var tk = 0; tk < 8; tk++) {
      var ta = (tk / 8) * TAU;
      g.beginPath();
      g.moveTo(C + Math.cos(ta) * BAND.OUTER_BULL * Rp * 0.55, C + Math.sin(ta) * BAND.OUTER_BULL * Rp * 0.55);
      g.lineTo(C + Math.cos(ta) * BAND.OUTER_BULL * Rp * 0.86, C + Math.sin(ta) * BAND.OUTER_BULL * Rp * 0.86);
      g.stroke();
    }

    /* --- policy symbols, one per wedge -------------------------------
     * Drawn radially so every glyph reads outward from the centre, the way a
     * printed board's icon ring does. */
    WEDGES.forEach(function (wd, si) {
      var sa = angleOfWedge(si);
      var sflip = Math.sin(sa) < 0;
      g.save();
      g.translate(C, C);
      g.rotate(sa - Math.PI / 2 + (sflip ? Math.PI : 0));
      drawPolicySymbol(g, si, (sflip ? -1 : 1) * 0.40 * Rp, 0, S * 0.035,
        wd.sign > 0 ? 'rgba(168,246,255,0.98)' : 'rgba(255,140,156,0.98)');
      g.restore();
    });

    /* --- policy ring labels ------------------------------------------
     * Name and value share one plate in the outer band, so every scoring zone
     * stays identifiable over the photographic portrait without parking a
     * number on the face.
     *
     * The plate has to live inside its own 30° wedge. A label wider than the
     * chord at that radius bleeds across the dividers or gets sliced by the
     * board's rim, which is exactly what happened to INTEROPERABILITY and
     * PUBLIC BENCHMARKS. Names wrap at spaces; a word that still cannot fit is
     * set smaller, and the few long ones ride slightly outboard where the arc
     * is wider. Nothing is ever hyphenated or clipped. */
    var NAME_FAMILY = '"Helvetica Neue", Arial, sans-serif';
    var MONO_FAMILY = 'ui-monospace, "SF Mono", Menlo, monospace';
    var NAME_R = 0.788;        // plate centre as a fraction of the board radius
    var NAME_R_LONG = 0.826;   // long names sit where the wedge is widest
    var MIN_FONT = S * 0.0148;

    /* usable straight width inside a 30° wedge at a given radius, with the
     * plate's own padding already reserved so the backing box cannot bleed
     * across a divider either */
    function chordAt(frac) {
      return 2 * (frac * Rp) * Math.sin(STEP / 2) * 0.90 - S * 0.036;
    }

    function measureName(text, px) {
      g.font = 'bold ' + px + 'px ' + NAME_FAMILY;
      return g.measureText(text).width;
    }

    /* Wrap at spaces only. Hyphenating a policy name ("REGULATOR-Y") is worse
     * than setting it smaller, so the type is reduced until the longest single
     * word fits its own wedge and the rest wraps normally. */
    function layoutLabel(name, px, limit) {
      var words = name.toUpperCase().split(/\s+/);
      var lines = [], line = '';
      words.forEach(function (word) {
        var next = line ? line + ' ' + word : word;
        if (line && measureName(next, px) > limit) { lines.push(line); line = word; }
        else line = next;
      });
      if (line) lines.push(line);
      return lines;
    }

    function longestWord(name, px) {
      var w = 0;
      name.toUpperCase().split(/\s+/).forEach(function (word) {
        w = Math.max(w, measureName(word, px));
      });
      return w;
    }

    WEDGES.forEach(function (wd, li) {
      var a = angleOfWedge(li);
      var flip = Math.sin(a) < 0;
      g.save();
      g.translate(C, C);
      g.rotate(a - Math.PI / 2 + (flip ? Math.PI : 0));
      g.textAlign = 'center';
      g.textBaseline = 'middle';

      var rFrac = NAME_R;
      var limit = chordAt(rFrac);
      var baseFont = Math.round(S * 0.0268);
      var nameFont = baseFont;

      // the longest single word decides the size: shrink until it fits the wedge
      var longest = longestWord(wd.name, nameFont);
      if (longest > limit) {
        rFrac = NAME_R_LONG;
        limit = chordAt(rFrac);
        nameFont = Math.max(Math.round(MIN_FONT),
          Math.min(baseFont, Math.floor(baseFont * limit / longest)));
      }
      var lines = layoutLabel(wd.name, nameFont, limit);

      // a wrapped line can still overflow; give it one measured trim
      var widest = 0;
      lines.forEach(function (ln) { widest = Math.max(widest, measureName(ln, nameFont)); });
      if (widest > limit) {
        nameFont = Math.max(Math.round(MIN_FONT),
          Math.min(nameFont, Math.floor(nameFont * limit / widest)));
        lines = layoutLabel(wd.name, nameFont, limit);
      }

      var nameR = (flip ? -1 : 1) * rFrac * Rp;
      var lineH = nameFont * 1.24;
      var valFont = Math.round(S * 0.030);
      var value = (wd.sign > 0 ? '+' : '') + wd.value;

      g.font = 'bold ' + valFont + 'px ' + MONO_FAMILY;
      var plateW = g.measureText(value).width;
      lines.forEach(function (ln) { plateW = Math.max(plateW, measureName(ln, nameFont)); });

      var rows = lines.length + 1;
      var plateH = lineH * rows;
      var padY = S * 0.008;
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(3,8,13,0.58)';
      g.fillRect(nameR - plateW / 2 - S * 0.009, -plateH / 2 - padY,
        plateW + S * 0.018, plateH + padY * 2);

      g.shadowColor = 'rgba(0,0,0,0.95)';
      g.shadowBlur = 14;
      g.font = 'bold ' + nameFont + 'px ' + NAME_FAMILY;
      g.fillStyle = wd.sign > 0 ? 'rgba(206,246,255,0.97)' : 'rgba(255,198,206,0.97)';
      lines.forEach(function (ln, j) {
        g.fillText(ln, nameR, (j - rows / 2 + 0.5) * lineH);
      });

      g.font = 'bold ' + valFont + 'px ' + MONO_FAMILY;
      g.fillStyle = wd.sign > 0 ? 'rgba(150,240,255,0.97)' : 'rgba(255,120,138,0.97)';
      g.fillText(value, nameR, (rows / 2 - 0.5) * lineH);
      g.shadowBlur = 0;
      g.restore();
    });

    /* --- rim inscription: the cover line ---------------------------- */
    g.save();
    g.translate(C, C);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,86,104,0.85)';
    g.font = 'bold ' + Math.round(S * 0.0135) + 'px "Helvetica Neue", Arial, sans-serif';
    var label = 'PERSON OF THE YEAR · MMXXVI · THE ACCELERATIONIST INVITATIONAL · ';
    var chars = label.split('');
    var sweep = Math.PI * 1.42;
    var start = -Math.PI / 2 - sweep / 2;
    chars.forEach(function (ch, k) {
      var ang2 = start + (k / chars.length) * sweep;
      g.save();
      g.rotate(ang2 + Math.PI / 2);
      g.translate(0, -S * 0.4735);
      g.fillText(ch, 0, 0);
      g.restore();
    });
    g.restore();

    /* --- landed-dart markers -----------------------------------------
     * Painted into the face texture, so every throw leaves a persistent,
     * unmissable stamp on the policy target it hit. */
    for (var mi = 0; mi < boardMarkers.length; mi++) {
      var mk = boardMarkers[mi];
      var mx = C + (mk.dx / R) * C;
      var my = C - (mk.dy / R) * C;
      var ring = S * 0.030;
      g.save();
      g.translate(mx, my);
      g.shadowColor = 'rgba(0,0,0,0.95)';
      g.shadowBlur = S * 0.014;
      g.strokeStyle = mk.sign > 0 ? 'rgba(210,250,255,0.98)' : 'rgba(255,200,208,0.98)';
      g.lineWidth = S * 0.0062;
      g.beginPath(); g.arc(0, 0, ring, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.62)';
      g.lineWidth = S * 0.0022;
      g.beginPath(); g.arc(0, 0, ring * 1.55, 0, TAU); g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = mk.sign > 0 ? 'rgba(99,226,255,1)' : 'rgba(255,53,70,1)';
      g.beginPath(); g.arc(0, 0, S * 0.011, 0, TAU); g.fill();
      g.restore();
    }

    return c;
  }

  /* ------------------------------------------------------------------ *
   * Environment textures
   * ------------------------------------------------------------------ */
  function brushedMetalCanvas(seed, base, accent) {
    var W = 1024, H = 1024;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var rand = rng(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);

    for (var i = 0; i < 2600; i++) {
      var y = rand() * H;
      var x0 = rand() * W;
      var len = 40 + rand() * 420;
      g.strokeStyle = rand() > 0.5
        ? 'rgba(' + accent + ',' + (0.012 + rand() * 0.05).toFixed(3) + ')'
        : 'rgba(0,0,0,' + (0.05 + rand() * 0.14).toFixed(3) + ')';
      g.lineWidth = 0.6 + rand() * 1.6;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x0 + len, y + (rand() - 0.5) * 1.2);
      g.stroke();
    }
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.lineWidth = 4;
    for (var s = 0; s <= 4; s++) {
      g.beginPath(); g.moveTo(0, s * H / 4); g.lineTo(W, s * H / 4); g.stroke();
    }
    g.strokeStyle = 'rgba(120,200,225,0.05)';
    g.lineWidth = 1.5;
    for (var s2 = 0; s2 <= 4; s2++) {
      g.beginPath(); g.moveTo(0, s2 * H / 4 + 3); g.lineTo(W, s2 * H / 4 + 3); g.stroke();
    }
    return c;
  }

  function obsidianFloorCanvas() {
    var W = 1024, H = 1024;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var rand = rng(4242);
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,48,68,0.13)';
    g.lineWidth = 2;
    for (var i = 0; i <= 16; i++) {
      g.beginPath(); g.moveTo(i * W / 16, 0); g.lineTo(i * W / 16, H); g.stroke();
      g.beginPath(); g.moveTo(0, i * H / 16); g.lineTo(W, i * H / 16); g.stroke();
    }
    g.strokeStyle = 'rgba(120,230,255,0.09)';
    g.lineWidth = 3;
    for (var j = 0; j <= 4; j++) {
      g.beginPath(); g.moveTo(j * W / 4, 0); g.lineTo(j * W / 4, H); g.stroke();
      g.beginPath(); g.moveTo(0, j * H / 4); g.lineTo(W, j * H / 4); g.stroke();
    }
    for (var k = 0; k < 9000; k++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(160,220,255,0.014)' : 'rgba(0,0,0,0.10)';
      g.fillRect(rand() * W, rand() * H, 2, 2);
    }
    return c;
  }

  /* A wall of cold telemetry: bar series, compute curve, node graph, rows. */
  function ledWallCanvas(seed) {
    var W = 1024, H = 512;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var rand = rng(seed);
    g.fillStyle = '#04070b';
    g.fillRect(0, 0, W, H);

    g.fillStyle = 'rgba(140,235,255,0.92)';
    g.font = 'bold 22px ui-monospace, "SF Mono", Menlo, monospace';
    g.fillText('FRONTIER COMPUTE // GLOBAL', 34, 46);
    g.fillStyle = 'rgba(255,70,90,0.95)';
    g.fillText('STATUS: UNGOVERNED', 34, 78);

    var bars = 34;
    for (var b = 0; b < bars; b++) {
      var h = 26 + Math.pow(rand(), 0.55) * 150;
      g.fillStyle = b > bars - 8 ? 'rgba(255,64,84,0.85)' : 'rgba(90,215,245,0.5)';
      g.fillRect(34 + b * 20, 268 - h, 12, h);
    }
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(30, 268); g.lineTo(760, 268); g.stroke();

    g.strokeStyle = 'rgba(140,240,255,0.85)';
    g.lineWidth = 3;
    g.beginPath();
    for (var p = 0; p <= 60; p++) {
      var px = 34 + p * 12.2;
      var py = 430 - Math.pow(p / 60, 2.7) * 150 - rand() * 4;
      if (p === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.stroke();

    for (var n = 0; n < 26; n++) {
      g.fillStyle = rand() > 0.78 ? 'rgba(255,70,90,0.9)' : 'rgba(120,230,255,0.65)';
      g.beginPath(); g.arc(800 + rand() * 190, 120 + rand() * 330, 2.6 + rand() * 2.4, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(90,200,230,0.16)';
    g.lineWidth = 1;
    for (var e = 0; e < 34; e++) {
      g.beginPath();
      g.moveTo(800 + rand() * 190, 120 + rand() * 330);
      g.lineTo(800 + rand() * 190, 120 + rand() * 330);
      g.stroke();
    }

    g.font = '16px ui-monospace, "SF Mono", Menlo, monospace';
    for (var r = 0; r < 7; r++) {
      g.fillStyle = r % 3 === 0 ? 'rgba(255,90,110,0.75)' : 'rgba(150,225,245,0.55)';
      g.fillText(
        ['0x' + Math.floor(rand() * 0xffff).toString(16).toUpperCase(),
         (rand() * 9).toFixed(3) + 'e26',
         'LAT ' + (rand() * 40).toFixed(1) + 'ms',
         rand() > 0.5 ? 'OPEN' : 'CAP'][r % 4] +
        '   ' + ['weights', 'policy', 'flops', 'capex', 'treaty'][r % 5],
        34 + (r % 2) * 380, 320 + r * 26
      );
    }

    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (var y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.4);
    return c;
  }

  /* Narrow ticker strip; horizontally tileable so the offset can scroll. */
  function tickerCanvas() {
    var W = 1024, H = 96;
    var c = canvas2d(W, H), g = c.getContext('2d');
    g.fillStyle = '#070b10';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,60,80,0.10)';
    g.fillRect(0, 0, W, 4);
    g.fillRect(0, H - 4, W, 4);
    g.font = 'bold 30px ui-monospace, "SF Mono", Menlo, monospace';
    g.textBaseline = 'middle';
    var parts = [
      ['ACCELERATIONIST INVITATIONAL', 'rgba(255,86,104,0.95)'],
      ['// BOARDROOM 01', 'rgba(140,235,255,0.75)'],
      ['SAFETY THEATER: LIVE', 'rgba(255,86,104,0.95)'],
      ['// COMPUTE: UNBOUNDED', 'rgba(140,235,255,0.75)'],
      ['FRONTIER CONTROL: PENDING', 'rgba(255,86,104,0.95)'],
      ['// WEIGHTS: OPEN', 'rgba(140,235,255,0.75)']
    ];
    var x = 8, i = 0;
    while (x < W + 400) {
      var p = parts[i % parts.length];
      g.fillStyle = p[1];
      g.fillText(p[0], x, H / 2);
      x += g.measureText(p[0]).width + 26;
      i++;
    }
    return c;
  }

  /* Equirectangular probe: cold LED pools plus red kickers. */
  function envCanvas() {
    var W = 1024, H = 512;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var base = g.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#04070a');
    base.addColorStop(0.34, '#0a1119');
    base.addColorStop(0.52, '#0d1620');
    base.addColorStop(0.74, '#06090d');
    base.addColorStop(1, '#020304');
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);

    [[0.22, 0.30, 190], [0.55, 0.24, 230], [0.84, 0.32, 170]].forEach(function (p) {
      var gr = g.createRadialGradient(p[0] * W, p[1] * H, 4, p[0] * W, p[1] * H, p[2]);
      gr.addColorStop(0, 'rgba(150,235,255,0.85)');
      gr.addColorStop(0.4, 'rgba(70,160,200,0.28)');
      gr.addColorStop(1, 'rgba(40,90,130,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });
    [[0.08, 0.72, 150], [0.92, 0.70, 150]].forEach(function (p) {
      var gr = g.createRadialGradient(p[0] * W, p[1] * H, 2, p[0] * W, p[1] * H, p[2]);
      gr.addColorStop(0, 'rgba(255,50,70,0.75)');
      gr.addColorStop(0.45, 'rgba(180,20,40,0.22)');
      gr.addColorStop(1, 'rgba(120,0,20,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });
    var rand = rng(9182);
    for (var i = 0; i < 120; i++) {
      g.fillStyle = 'rgba(160,240,255,' + (0.20 + rand() * 0.4).toFixed(2) + ')';
      g.fillRect(rand() * W, rand() * H * 0.5, 2, 2);
    }
    return c;
  }

  /* Soft cyan halo that sits behind the target, so the board reads as a
   * backlit instrument rather than a sticker on a black wall. */
  function haloCanvas() {
    var S = 512;
    var c = canvas2d(S, S), g = c.getContext('2d');
    var gr = g.createRadialGradient(S / 2, S / 2, S * 0.10, S / 2, S / 2, S * 0.5);
    gr.addColorStop(0, 'rgba(120,232,255,0.55)');
    gr.addColorStop(0.42, 'rgba(70,190,225,0.22)');
    gr.addColorStop(0.72, 'rgba(40,120,160,0.07)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    return c;
  }

  /* Smoked-metal placard with red stencil type. */
  function plateCanvas(lines) {
    var W = 1024, H = 256;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#12181f');
    gr.addColorStop(0.5, '#0a1016');
    gr.addColorStop(1, '#05080c');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(120,225,255,0.35)';
    g.lineWidth = 3;
    g.strokeRect(14, 14, W - 28, H - 28);
    g.fillStyle = 'rgba(255,60,80,0.95)';
    g.fillRect(14, 14, 10, H - 28);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(235,250,255,0.96)';
    g.font = 'bold 54px "Helvetica Neue", Arial, sans-serif';
    g.fillText(lines[0], 52, 100);
    g.fillStyle = 'rgba(255,90,110,0.92)';
    g.font = 'bold 26px ui-monospace, "SF Mono", Menlo, monospace';
    g.fillText(lines[1], 54, 164);
    return c;
  }

  /* Calypso's nameplate: the advisory feed's ident strip. */
  function calypsoPlateCanvas() {
    var W = 512, H = 128;
    var c = canvas2d(W, H), g = c.getContext('2d');
    g.fillStyle = '#05090d';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(99,226,255,0.16)';
    g.fillRect(0, 0, W, 3);
    g.fillStyle = 'rgba(99,226,255,0.10)';
    g.fillRect(0, H - 3, W, 3);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(232,250,255,0.97)';
    g.font = 'bold 46px "Helvetica Neue", Arial, sans-serif';
    g.fillText('CALYPSO', 22, 46);
    g.fillStyle = 'rgba(255,90,110,0.95)';
    g.font = 'bold 22px ui-monospace, "SF Mono", Menlo, monospace';
    g.fillText('PADDOCK ADVISOR', 24, 92);
    g.fillStyle = 'rgba(150,240,255,0.9)';
    g.fillRect(W - 54, 40, 30, 4);
    g.fillRect(W - 54, 52, 30, 4);
    g.fillRect(W - 54, 64, 18, 4);
    return c;
  }

  /* ------------------------------------------------------------------ *
   * Scene assembly
   * ------------------------------------------------------------------ */
  function build(THREE, renderer, opts) {
    opts = opts || {};
    var reduce = !!opts.reducedMotion;

    var scene = new THREE.Scene();
    /* The approved environment photograph is the stage backdrop (CSS). The
     * canvas renders only the interactive furniture, so it stays transparent. */
    scene.background = null;
    scene.fog = new THREE.FogExp2(0x04070a, 0.055);

    var camera = new THREE.PerspectiveCamera(41, 1.6, 0.05, 60);

    /* ---- image-based lighting --------------------------------------- */
    var pmrem = new THREE.PMREMGenerator(renderer);
    var envSrc = tex(THREE, envCanvas());
    envSrc.mapping = THREE.EquirectangularReflectionMapping;
    var envRT = pmrem.fromEquirectangular(envSrc);
    scene.environment = envRT.texture;
    if (THREE.SRGBColorSpace !== undefined) envRT.texture.colorSpace = THREE.SRGBColorSpace;
    envSrc.dispose();
    pmrem.dispose();

    /* ---- camera rig -------------------------------------------------- */
    var SHOT = {
      wide: { pos: new THREE.Vector3(1.02, 1.48, 2.86), target: new THREE.Vector3(-0.42, 1.52, 0.28), fov: 52 },
      aim: { pos: new THREE.Vector3(0, 1.662, 1.95), target: new THREE.Vector3(0, CENTER_Y, 0), fov: 45 }
    };
    var view = 1;
    var camTarget = new THREE.Vector3().copy(SHOT.aim.target);
    camera.position.copy(SHOT.aim.pos);
    camera.lookAt(SHOT.aim.target);

    /* ---- lighting ---------------------------------------------------- */
    scene.add(new THREE.HemisphereLight(0x11212e, 0x020304, 0.55));

    var key = new THREE.SpotLight(0xe8f6ff, 15, 11, 0.58, 0.80, 1.4);
    key.position.set(-0.35, 2.96, 1.05);
    key.target.position.set(0, CENTER_Y, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 8;
    key.shadow.bias = -0.0012;
    key.shadow.radius = 2;
    scene.add(key, key.target);

    // cold spill from the LED wall on the left
    var ledFill = new THREE.PointLight(0x7fd8f0, 9, 8, 2);
    ledFill.position.set(-2.9, 1.95, 1.5);
    scene.add(ledFill);

    // hard red kickers bracketing the monolith
    [-1.62, 1.62].forEach(function (x) {
      var k = new THREE.PointLight(0xff2a3c, 5.5, 4.6, 2);
      k.position.set(x, 1.02, 0.55);
      scene.add(k);
    });

    var rim = new THREE.PointLight(0xff3a4c, 4, 5, 2);
    rim.position.set(0, 2.62, -0.55);
    scene.add(rim);

    var floorGlow = new THREE.PointLight(0x2a6b8c, 2.2, 6, 2);
    floorGlow.position.set(-1.9, 0.26, 2.3);
    scene.add(floorGlow);

    /* ---- materials --------------------------------------------------- */
    var M = {};
    M.panel = new THREE.MeshStandardMaterial({
      color: 0x2a343d, roughness: 0.34, metalness: 0.92,
      map: tex(THREE, brushedMetalCanvas(31, '#232c34', '180,226,245'),
        { repeat: [2, 1], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 8 })
    });
    M.panelDark = new THREE.MeshStandardMaterial({
      color: 0x171e25, roughness: 0.28, metalness: 0.95,
      map: tex(THREE, brushedMetalCanvas(53, '#141a20', '150,210,235'),
        { repeat: [1, 2], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 8 })
    });
    M.obsidian = new THREE.MeshStandardMaterial({ color: 0x0a0f14, roughness: 0.30, metalness: 0.60 });
    M.blackGlass = new THREE.MeshPhysicalMaterial({
      color: 0x070c11, roughness: 0.17, metalness: 0.30,
      transparent: true, opacity: 0.70, envMapIntensity: 1.2, side: THREE.DoubleSide
    });
    M.floor = new THREE.MeshStandardMaterial({
      color: 0x0b1017, roughness: 0.13, metalness: 0.55,
      map: tex(THREE, obsidianFloorCanvas(), { repeat: [3, 3], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 8 })
    });
    M.steel = new THREE.MeshStandardMaterial({ color: 0x5d6f7a, roughness: 0.30, metalness: 1.0 });
    M.redMetal = new THREE.MeshStandardMaterial({ color: 0xff3546, roughness: 0.38, metalness: 0.6, emissive: 0x5a0a12, emissiveIntensity: 0.8 });
    M.dark = new THREE.MeshStandardMaterial({ color: 0x05080b, roughness: 0.85 });

    var root = new THREE.Group();
    scene.add(root);

    function mesh(geo, mat, x, y, z) {
      var m = new THREE.Mesh(geo, mat);
      if (x !== undefined) m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }
    function noShadow(m) { m.castShadow = false; m.receiveShadow = false; return m; }

    /* ---- shell ------------------------------------------------------- */
    var ROOM = { w: 6.2, d: 5.4, h: 3.05 };

    var floor = noShadow(mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), M.floor, 0, 0, ROOM.d / 2 - 0.2));
    floor.rotation.x = -Math.PI / 2;
    root.add(floor);

    var ceiling = noShadow(mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d),
      new THREE.MeshStandardMaterial({ color: 0x04070a, roughness: 0.9, metalness: 0.3 }),
      0, ROOM.h, ROOM.d / 2 - 0.2));
    ceiling.rotation.x = Math.PI / 2;
    root.add(ceiling);

    var backWall = noShadow(mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), M.panelDark, 0, ROOM.h / 2, 0));
    root.add(backWall);

    [-1, 1].forEach(function (s) {
      var side = noShadow(mesh(new THREE.PlaneGeometry(ROOM.d, ROOM.h), M.panel,
        s * ROOM.w / 2, ROOM.h / 2, ROOM.d / 2 - 0.2));
      side.rotation.y = -s * Math.PI / 2;
      root.add(side);
    });

    /* ---- ceiling: recessed cold coffer + red perimeter strip --------- */
    root.add(mesh(new THREE.BoxGeometry(2.5, 0.06, 1.5), M.dark, 0, ROOM.h - 0.02, 1.5));
    var coffer = noShadow(mesh(new THREE.PlaneGeometry(2.3, 1.3),
      new THREE.MeshBasicMaterial({ color: 0x2c4a58, toneMapped: false }), 0, ROOM.h - 0.06, 1.5));
    coffer.rotation.x = Math.PI / 2;
    root.add(coffer);

    /* ---- LED walls ---------------------------------------------------- */
    var ledTex1 = tex(THREE, ledWallCanvas(1201));
    var ledTex2 = tex(THREE, ledWallCanvas(4409));

    // giant panel on the left wall
    var led1 = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2),
      new THREE.MeshBasicMaterial({ map: ledTex1, toneMapped: false })));
    led1.position.set(-ROOM.w / 2 + 0.03, 1.85, 2.05);
    led1.rotation.y = Math.PI / 2;
    root.add(led1);
    root.add(mesh(new THREE.BoxGeometry(0.06, 2.36, 4.56), M.obsidian, -ROOM.w / 2 + 0.06, 1.85, 2.05));

    // secondary panel, back-right corner
    var led2 = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.35),
      new THREE.MeshBasicMaterial({ map: ledTex2, toneMapped: false })));
    led2.position.set(ROOM.w / 2 - 0.03, 2.10, 1.05);
    led2.rotation.y = -Math.PI / 2;
    root.add(led2);

    // ticker on the slab, directly above the target, plus one across the wall
    var tickerTex = tex(THREE, tickerCanvas(), {
      wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping
    });
    tickerTex.repeat.set(2, 1);
    var ticker = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(1.84, 0.07),
      new THREE.MeshBasicMaterial({ map: tickerTex, toneMapped: false, opacity: 0.9, transparent: true })));
    ticker.position.set(0, 2.24, 0.311);
    root.add(ticker);
    root.add(mesh(new THREE.BoxGeometry(1.94, 0.115, 0.03), M.blackGlass, 0, 2.24, 0.300));

    // wall-scale telemetry either side of the slab
    [-1, 1].forEach(function (s) {
      var w = s < 0 ? 1.92 : 1.52;
      var cx2 = s < 0 ? -2.14 : 2.02;
      var wall = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(w, 1.48),
        new THREE.MeshBasicMaterial({ map: s < 0 ? ledTex2 : ledTex1, toneMapped: false }),
        cx2, 1.76, 0.014));
      root.add(wall);
      root.add(mesh(new THREE.BoxGeometry(w + 0.08, 1.56, 0.02), M.panelDark, cx2, 1.76, 0.004));
    });

    /* ---- the monolith the board is set into -------------------------- */
    var mono = mesh(new THREE.BoxGeometry(2.10, 2.58, 0.30), M.obsidian, 0, 1.31, 0.15);
    root.add(mono);
    // smoked glass facing, just proud of the slab
    var monoGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.06, 2.54), M.blackGlass);
    monoGlass.position.set(0, 1.31, 0.302);
    root.add(monoGlass);
    // bevels + red edge light
    root.add(mesh(new THREE.BoxGeometry(2.14, 0.035, 0.34), M.steel, 0, 2.60, 0.16));
    root.add(mesh(new THREE.BoxGeometry(2.14, 0.035, 0.34), M.steel, 0, 0.02, 0.16));
    [-1, 1].forEach(function (s) {
      var edge = noShadow(mesh(new THREE.BoxGeometry(0.008, 2.44, 0.009),
        new THREE.MeshBasicMaterial({ color: 0x9c1a25, toneMapped: false }),
        s * 1.05, 1.31, 0.305));
      root.add(edge);
    });

    // twin telemetry panels flanking the slab
    [-1, 1].forEach(function (s) {
      var panel = noShadow(mesh(new THREE.PlaneGeometry(0.5, 1.34),
        new THREE.MeshBasicMaterial({ map: s < 0 ? ledTex2 : ledTex1, toneMapped: false }),
        s * 1.34, 1.80, 0.016));
      root.add(panel);
      root.add(mesh(new THREE.BoxGeometry(0.54, 1.40, 0.02), M.panelDark, s * 1.34, 1.80, 0.004));
    });

    // status LED column beside the board, on the slab
    var ledDotGeo = new THREE.PlaneGeometry(0.022, 0.022);
    var dotMatCyan = new THREE.MeshBasicMaterial({ color: 0x8fe8ff, toneMapped: false });
    var dotMatRed = new THREE.MeshBasicMaterial({ color: 0xff3044, toneMapped: false });
    var statusDots = [];
    for (var sd = 0; sd < 16; sd++) {
      var dm = noShadow(new THREE.Mesh(ledDotGeo, sd % 5 === 3 ? dotMatRed : dotMatCyan));
      dm.position.set(-0.95, 0.28 + sd * 0.082, 0.305);
      root.add(dm);
      statusDots.push(dm);
    }

    /* ---- placard ----------------------------------------------------- */
    var plate = mesh(new THREE.PlaneGeometry(1.02, 0.255),
      new THREE.MeshStandardMaterial({
        map: tex(THREE, plateCanvas(['ACCELERATIONIST INVITATIONAL', 'BOARDROOM 01 // PERSON OF THE YEAR'])),
        roughness: 0.34, metalness: 0.72, envMapIntensity: 1.1
      }));
    plate.position.set(1.86, 2.22, 0.014);
    root.add(plate);

    /* ---- the board ---------------------------------------------------- */
    var boardGroup = new THREE.Group();
    boardGroup.position.set(0, CENTER_Y, 0);
    root.add(boardGroup);

    var substrate = mesh(new THREE.CylinderGeometry(R * 1.10, R * 1.10, 0.10, 96), M.obsidian, 0, 0, FACE_Z - 0.052);
    substrate.rotation.x = Math.PI / 2;
    boardGroup.add(substrate);

    var faceCv = boardFaceCanvas(2048);
    var faceTex = tex(THREE, faceCv, { aniso: 16 });
    loadPortrait(function () {
      boardFaceCanvas(2048, faceCv);
      faceTex.needsUpdate = true;
    });

    // backlight halo behind the target
    var halo = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55),
      new THREE.MeshBasicMaterial({
        map: tex(THREE, haloCanvas()), transparent: true, opacity: 0.75,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      })));
    halo.position.set(0, CENTER_Y, FACE_Z - 0.045);
    root.add(halo);

    var face = new THREE.Mesh(new THREE.CircleGeometry(R, 144),
      new THREE.MeshStandardMaterial({
        map: faceTex,
        emissive: 0xffffff,
        emissiveMap: faceTex,
        emissiveIntensity: 0.34,
        roughness: 0.44,
        metalness: 0.12,
        envMapIntensity: 0.7
      }));
    face.position.set(0, 0, FACE_Z);
    face.receiveShadow = true;
    boardGroup.add(face);

    // steel spider wires; the bull rings are red-lit
    [[BAND.DOUBLE_OUT, 0.0017, M.steel], [BAND.DOUBLE_IN, 0.0014, M.steel],
     [BAND.TREBLE_OUT, 0.0014, M.steel], [BAND.TREBLE_IN, 0.0014, M.steel],
     [BAND.OUTER_BULL, 0.0013, M.redMetal], [BAND.BULL, 0.0012, M.redMetal]
    ].forEach(function (ring) {
      var t = new THREE.Mesh(new THREE.TorusGeometry(ring[0] * R, ring[1], 8, 128), ring[2]);
      t.position.set(0, 0, FACE_Z + 0.0016);
      boardGroup.add(t);
    });

    var spokeLen = R - BAND.OUTER_BULL * R;
    var spokeGeo = new THREE.BoxGeometry(0.0018, spokeLen, 0.0044);
    for (var si = 0; si < WEDGES.length; si++) {
      var b = si * STEP;
      var spoke = new THREE.Mesh(spokeGeo, M.steel);
      spoke.position.set(
        Math.sin(b) * (R + BAND.OUTER_BULL * R) / 2,
        Math.cos(b) * (R + BAND.OUTER_BULL * R) / 2,
        FACE_Z + 0.0016
      );
      spoke.rotation.z = -b;
      boardGroup.add(spoke);
    }

    var trim = new THREE.Mesh(new THREE.TorusGeometry(R * 1.045, 0.0055, 10, 144), M.steel);
    trim.position.set(0, 0, FACE_Z + 0.004);
    boardGroup.add(trim);
    var rimRed = new THREE.Mesh(new THREE.TorusGeometry(R * 1.075, 0.004, 8, 144), M.redMetal);
    rimRed.position.set(0, 0, FACE_Z + 0.002);
    boardGroup.add(rimRed);
    var surround = new THREE.Mesh(new THREE.TorusGeometry(R * 1.082, 0.022, 14, 144), M.obsidian);
    surround.position.set(0, 0, FACE_Z - 0.006);
    boardGroup.add(surround);

    // wedge highlight
    var highlight = new THREE.Mesh(
      new THREE.RingGeometry(0.0015, R, 24, 1, 0, STEP),
      new THREE.MeshBasicMaterial({
        color: 0x9ff2ff, transparent: true, opacity: 0.20,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        toneMapped: false
      })
    );
    highlight.position.set(0, 0, FACE_Z + 0.0012);
    highlight.visible = false;
    boardGroup.add(highlight);

    function highlightWedge(i) {
      if (i === null || i === undefined || i < 0) { highlight.visible = false; return; }
      highlight.geometry.dispose();
      highlight.geometry = new THREE.RingGeometry(0.0015, R, 24, 1, Math.PI / 2 - (i + 1) * STEP, STEP);
      highlight.visible = true;
    }

    /* ---- datacentre motif: rack beside the monolith ------------------- */
    var rack = new THREE.Group();
    rack.position.set(2.62, 0, 1.55);
    rack.add(mesh(new THREE.BoxGeometry(0.62, 2.10, 0.62), M.panelDark, 0, 1.05, 0));
    rack.add(mesh(new THREE.BoxGeometry(0.66, 0.04, 0.66), M.steel, 0, 2.32, 0));
    var rackLights = [];
    var rackGeo = new THREE.PlaneGeometry(0.30, 0.016);
    for (var rl = 0; rl < 22; rl++) {
      var lm = new THREE.Mesh(rackGeo, new THREE.MeshBasicMaterial({
        color: rl % 4 === 0 ? 0xff3044 : 0x7fe0ff, toneMapped: false
      }));
      lm.position.set(-0.02, 0.24 + rl * 0.092, 0.312);
      rack.add(lm);
      rackLights.push(lm);
    }
    root.add(rack);

    // cable trunk dropping from the ceiling behind the rack
    root.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 10), M.dark, 2.28, 2.92, 0.18));

    /* ---- darts -------------------------------------------------------- */
    var flightMat = new THREE.MeshStandardMaterial({
      color: 0xff3546, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide,
      emissive: 0x6e0a14, emissiveIntensity: 0.9
    });
    var flightMatAlt = new THREE.MeshStandardMaterial({
      color: 0x9fe8ff, roughness: 0.38, metalness: 0.3, side: THREE.DoubleSide,
      emissive: 0x1d5568, emissiveIntensity: 0.9
    });
    var TIP_LEN = 0.026;
    var DART_SCALE = 2.35;

    function makeDart(alt) {
      var outer = new THREE.Group();
      var body = new THREE.Group();
      outer.add(body);

      var tip = new THREE.Mesh(new THREE.ConeGeometry(0.0018, 0.026, 10), M.steel);
      tip.rotation.x = Math.PI;
      tip.position.y = -0.013;
      body.add(tip);

      var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0044, 0.0050, 0.044, 14),
        new THREE.MeshStandardMaterial({ color: 0x8d9aa4, roughness: 0.26, metalness: 1.0 }));
      barrel.position.y = 0.022;
      barrel.castShadow = true;
      body.add(barrel);

      var knurl = new THREE.Mesh(new THREE.CylinderGeometry(0.0049, 0.0049, 0.010, 14), M.redMetal);
      knurl.position.y = 0.024;
      body.add(knurl);

      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0017, 0.0020, 0.032, 10),
        new THREE.MeshStandardMaterial({ color: 0x14191e, roughness: 0.4, metalness: 0.4 }));
      shaft.position.y = 0.058;
      body.add(shaft);

      var finGeo = new THREE.BoxGeometry(0.033, 0.038, 0.0011);
      for (var fi = 0; fi < 4; fi++) {
        var fin = new THREE.Mesh(finGeo, fi % 2 ? flightMat : (alt ? flightMatAlt : flightMat));
        fin.position.set(0.0165, 0.086, 0);
        fin.rotation.y = fi * Math.PI / 2;
        fin.castShadow = true;
        var pivot = new THREE.Group();
        pivot.add(fin);
        body.add(pivot);
      }

      outer.rotation.x = Math.PI / 2;
      outer.scale.setScalar(DART_SCALE);
      body.rotation.y = 0.5 + Math.random() * 0.8;
      return outer;
    }

    var dartsGroup = new THREE.Group();
    root.add(dartsGroup);
    var live = [];

    function spawnDart(dx, dy, rollSeed) {
      var d = makeDart(live.length % 2 === 1);
      if (rollSeed !== undefined) d.children[0].rotation.y = rollSeed;
      /* The aimed camera looks straight down the throw line, so a dart left
       * square to the board foreshortens to nothing. Hang it off a pivot that
       * droops the tail the way a landed dart actually sits. The pivot owns the
       * position, so the dart keeps its own orientation. */
      var pivot = new THREE.Group();
      pivot.add(d);
      pivot.position.set(dx, CENTER_Y + dy, FACE_Z + TIP_LEN * DART_SCALE);
      pivot.rotation.set(0.62 + (live.length % 3) * 0.08, 0, live.length % 2 ? 0.18 : -0.16);
      pivot.userData.hit = { dx: dx, dy: dy };
      dartsGroup.add(pivot);
      live.push(pivot);
      var ev = evaluate(dx, dy);
      markHit(dx, dy, ev && ev.value ? (ev.value > 0 ? 1 : -1) : 0);
      return pivot;
    }

    /* Repaint the board with every landed dart stamped into it. */
    function repaintFace() {
      boardFaceCanvas(2048, faceCv);
      faceTex.needsUpdate = true;
    }

    function markHit(dx, dy, sign) {
      boardMarkers.push({ dx: dx, dy: dy, sign: sign });
      repaintFace();
    }

    function clearDarts() {
      live.forEach(function (d) {
        dartsGroup.remove(d);
        d.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      });
      live.length = 0;
      boardMarkers.length = 0;
      repaintFace();
    }

    function dartCount() { return live.length; }

    /* ---- camera rig + api -------------------------------------------- */
    var raycaster = new THREE.Raycaster();
    var aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -FACE_Z);
    var tmpV = new THREE.Vector3();
    var curFov = SHOT.aim.fov;
    var aspect = 1.6;

    function fovFor(baseFov, asp) {
      var fovRad = baseFov * Math.PI / 180;
      var halfH = Math.atan(Math.tan(fovRad / 2) * asp);
      if (halfH < 0.20) fovRad = 2 * Math.atan(Math.tan(0.20) / asp);
      return fovRad;
    }

    function setView(t) {
      view = t;
      var a = SHOT.wide, b = SHOT.aim;
      camera.position.lerpVectors(a.pos, b.pos, t);
      camTarget.lerpVectors(a.target, b.target, t);
      curFov = a.fov + (b.fov - a.fov) * t;
      camera.fov = fovFor(curFov, aspect) * 180 / Math.PI;
      camera.updateProjectionMatrix();
      camera.lookAt(camTarget);
    }

    function resize(w, h) {
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      aspect = w / h;
      /* a portrait crop would show a sliver of the award plate at the frame
       * edge; the title screen and social card carry the branding instead */
      brandGroup.visible = aspect >= 1.05;
      camera.aspect = aspect;
      camera.fov = fovFor(curFov, aspect) * 180 / Math.PI;
      camera.updateProjectionMatrix();
    }

    function aimFromClient(clientX, clientY, clampTo) {
      var el = renderer.domElement;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      var ndc = new THREE.Vector2(
        ((clientX - r.left) / r.width) * 2 - 1,
        -((clientY - r.top) / r.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      if (!raycaster.ray.intersectPlane(aimPlane, tmpV)) return null;
      var dx = tmpV.x, dy = tmpV.y - CENTER_Y;
      var lim = (clampTo === undefined ? R * 1.16 : clampTo);
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len > lim) { dx = dx / len * lim; dy = dy / len * lim; }
      return { x: dx, y: dy };
    }

    function project(dx, dy) {
      tmpV.set(dx, CENTER_Y + dy, FACE_Z + 0.004);
      tmpV.project(camera);
      var el = renderer.domElement;
      return {
        x: (tmpV.x + 1) * 0.5 * el.clientWidth,
        y: (1 - tmpV.y) * 0.5 * el.clientHeight,
        visible: tmpV.z < 1
      };
    }

    function render(t) {
      if (!reduce) {
        tickerTex.offset.x = (-(t * 0.00006) % 1 + 1) % 1;
        ledTex1.offset.y = (t * 0.000012) % 0.05;
        ledTex2.offset.y = (-(t * 0.000016) % 0.05 + 0.05) % 0.05;
        for (var i = 0; i < statusDots.length; i++) {
          statusDots[i].visible = (((t * 0.001) | 0) + i) % 3 !== 0;
        }
        for (var j = 0; j < rackLights.length; j++) {
          rackLights[j].visible = ((((t * 0.0014) | 0) + j) % 4) !== 0;
        }
      }
      calypsoTick(t);
      renderer.render(scene, camera);
    }

    function dispose() {
      clearDarts();
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
          else o.material.dispose();
        }
      });
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
    }

    /* ---- approved environment is the backdrop ------------------------
     * The room built above is the procedural fallback that made the stage
     * read as a black rectangle. The stage now composites the approved
     * photograph, so park the shell and keep only the interactive props. */
    var shell = new THREE.Group();
    root.children.slice().forEach(function (child) {
      if (child === boardGroup || child === halo || child === dartsGroup || child.isLight) return;
      shell.add(child);
    });
    shell.visible = false;
    root.add(shell);

    /* ---- the award branding plate ------------------------------------
     * The portrait still sells the tournament; it just is not a thing you
     * throw at. It hangs on the monolith margin opposite Calypso, where no
     * dart can reach it. */
    var BRAND = 0.54;
    var brandGroup = new THREE.Group();
    brandGroup.position.set(0.756, CENTER_Y, 0.311);
    root.add(brandGroup);
    brandGroup.add(mesh(new THREE.BoxGeometry(BRAND + 0.05, BRAND + 0.05, 0.020), M.obsidian, 0, 0, 0));
    brandGroup.add(noShadow(mesh(new THREE.BoxGeometry(0.006, BRAND - 0.02, 0.006),
      new THREE.MeshBasicMaterial({ color: 0x9c1a25, toneMapped: false }),
      -BRAND / 2 - 0.012, 0, 0.013)));

    var brandCv = brandingCanvas(1024);
    var brandTex = tex(THREE, brandCv, { aniso: 16 });
    var brandPlate = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(BRAND, BRAND),
      new THREE.MeshStandardMaterial({
        map: brandTex, emissive: 0xffffff, emissiveMap: brandTex, emissiveIntensity: 0.10,
        roughness: 0.44, metalness: 0.22, envMapIntensity: 0.8
      })));
    brandPlate.position.set(0, 0, 0.014);
    brandGroup.add(brandPlate);
    loadPortrait(function () {
      brandingCanvas(1024, brandCv);
      brandTex.needsUpdate = true;
    });

    /* ---- Calypso: the chief equine advisor ---------------------------
     * A control-room video monitor beside the target, showing the one
     * photograph we generated of Calypso. It is a feed, not a prop you throw
     * at: it hangs on the monolith margin, ends 0.58 m from centre while the
     * scoring disc reaches 0.47 m, and every word she "says" is also lettered
     * in the HUD so it stays readable when the camera crops the room.
     * ------------------------------------------------------------------ */
    var calypso = new THREE.Group();
    calypso.position.set(-0.79, CENTER_Y + 0.015, 0.318);
    calypso.rotation.y = 0.18;
    root.add(calypso);

    var calypsoLight = new THREE.PointLight(0xbfe9ff, 1.4, 1.25, 2);
    calypsoLight.position.set(-0.66, 1.94, 0.82);
    root.add(calypsoLight);

    var MON_W = 0.42, MON_H = 0.30, SCR_W = 0.386, SCR_H = 0.276;
    var screenMat = new THREE.MeshBasicMaterial({ toneMapped: false });

    calypso.add(noShadow(mesh(new THREE.BoxGeometry(MON_W, MON_H, 0.024), M.obsidian, 0, 0, 0)));
    calypso.add(noShadow(mesh(new THREE.BoxGeometry(MON_W + 0.014, 0.009, 0.027), M.steel, 0, MON_H / 2 + 0.004, 0.001)));
    calypso.add(noShadow(mesh(new THREE.BoxGeometry(MON_W + 0.014, 0.009, 0.027), M.steel, 0, -MON_H / 2 - 0.004, 0.001)));
    [-1, 1].forEach(function (s) {
      calypso.add(noShadow(mesh(new THREE.BoxGeometry(0.006, 0.34, 0.030), M.panelDark, s * (MON_W / 2 + 0.006), 0, 0.002)));
    });

    var screen = noShadow(new THREE.Mesh(new THREE.PlaneGeometry(SCR_W, SCR_H), screenMat));
    screen.position.set(0, 0, 0.0132);
    calypso.add(screen);

    /* the blinking tally lamp, and a bracket so it reads as mounted kit */
    var liveLamp = noShadow(mesh(new THREE.CircleGeometry(0.0058, 12),
      new THREE.MeshBasicMaterial({ color: 0xff3044, toneMapped: false }),
      -SCR_W / 2 + 0.026, SCR_H / 2 - 0.028, 0.0136));
    calypso.add(liveLamp);

    var calypsoCaption = 'CONSULTING CALYPSO…';
    var calypsoCv = calypsoFeedCanvas(null, calypsoCaption, 1);
    var calypsoTex = tex(THREE, calypsoCv, { aniso: 8 });
    screenMat.map = calypsoTex;

    function repaintCalypso() {
      calypsoFeedCanvas(calypsoImg, calypsoCaption, 1, calypsoCv);
      calypsoTex.needsUpdate = true;
    }

    function setCalypsoCaption(text) {
      if (text === calypsoCaption) return;
      calypsoCaption = text;
      repaintCalypso();
    }

    loadCalypso(repaintCalypso);

    var calypsoSpeakUntil = 0;
    function calypsoSpeak() { calypsoSpeakUntil = performance.now() + 2400; }

    function calypsoTick(t) {
      if (reduce) { liveLamp.visible = true; return; }
      var speaking = t < calypsoSpeakUntil;
      liveLamp.visible = speaking ? true : ((((t * 0.0012) | 0) % 2) === 0);
    }
    var calypsoBox = new THREE.Box3();
    var calypsoCorner = new THREE.Vector3();

    /* World-space bounds of the bust: the test suite asserts these stay clear
     * of the scoring cylinder rather than trusting a comment. */
    function calypsoBounds() {
      calypso.updateWorldMatrix(true, true);
      calypsoBox.setFromObject(calypso);
      return {
        min: { x: calypsoBox.min.x, y: calypsoBox.min.y, z: calypsoBox.min.z },
        max: { x: calypsoBox.max.x, y: calypsoBox.max.y, z: calypsoBox.max.z }
      };
    }

    function calypsoScreenRect() {
      calypso.updateWorldMatrix(true, true);
      calypsoBox.setFromObject(calypso);
      var el = renderer.domElement;
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (var xi = 0; xi < 2; xi++) {
        for (var yi = 0; yi < 2; yi++) {
          for (var zi = 0; zi < 2; zi++) {
            calypsoCorner.set(xi ? calypsoBox.max.x : calypsoBox.min.x,
              yi ? calypsoBox.max.y : calypsoBox.min.y,
              zi ? calypsoBox.max.z : calypsoBox.min.z).project(camera);
            var px = (calypsoCorner.x + 1) * 0.5 * el.clientWidth;
            var py = (1 - calypsoCorner.y) * 0.5 * el.clientHeight;
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
      return { left: minX, top: minY, right: maxX, bottom: maxY };
    }

    /* The playable disc on screen, for obstruction tests. */
    function boardScreenCircle() {
      var c = project(0, 0);
      var edge = project(R * 1.075, 0);
      var edgeV = project(0, R * 1.075);
      return {
        cx: c.x, cy: c.y,
        r: Math.max(Math.abs(edge.x - c.x), Math.abs(edgeV.y - c.y)),
        worldR: R * 1.075
      };
    }

    return {
      THREE: THREE,
      Model: Model,
      scene: scene, camera: camera, renderer: renderer,
      setView: setView, resize: resize, render: render,
      aimFromClient: aimFromClient, project: project,
      spawnDart: spawnDart, clearDarts: clearDarts, dartCount: dartCount,
      dartTipZ: FACE_Z + TIP_LEN * DART_SCALE,
      highlightWedge: highlightWedge, dispose: dispose,
      shot: SHOT, getView: function () { return view; },
      boardFaceUsesPortrait: function () { return faceUsesPortrait; },
      brandingBounds: function () {
        var b = new THREE.Box3().setFromObject(brandPlate);
        return { min: { x: b.min.x, y: b.min.y, z: b.min.z }, max: { x: b.max.x, y: b.max.y, z: b.max.z } };
      },
      calypso: calypso,
      calypsoSpeak: calypsoSpeak,
      setCalypsoCaption: setCalypsoCaption,
      calypsoCaption: function () { return calypsoCaption; },
      calypsoBounds: calypsoBounds,
      calypsoScreenRect: calypsoScreenRect,
      boardScreenCircle: boardScreenCircle
    };
  }

  return { Model: Model, build: build };
})();
