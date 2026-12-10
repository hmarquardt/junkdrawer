/*
 * DELAY DARIO — lounge.js
 * Procedural Three.js environment for the Accelerationist Invitational.
 * No external assets, no licenses to chase: every texture and mesh is generated at runtime.
 *
 * Exposes window.DelayDarioLounge = { Model, build }
 *   Model  — the single source of truth for board geometry + scoring bands.
 *            game.js and the tests both read this, so the picture on the board and the
 *            numbers in the scorecard can never disagree.
 *   build  — constructs the scene and returns a small controller api.
 */
window.DelayDarioLounge = (function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Board model
   *
   * Regulation steel-tip proportions, expressed as fractions of the
   * scoring radius so the geometry and the hit-testing share one set of
   * numbers. (Real board: 170mm scoring radius, 99/107mm treble,
   * 162mm double inner, 15.9mm outer bull, 6.35mm bull.)
   * ------------------------------------------------------------------ */
  var WEDGES = [
    { name: 'Permissionless R&D', value: 25, sign: 1 },
    { name: 'Regulatory Capture', value: -25, sign: -1 },
    { name: 'Open Weights', value: 20, sign: 1 },
    { name: 'Compute Caps', value: -20, sign: -1 },
    { name: 'Open Research', value: 18, sign: 1 },
    { name: 'Licensing Barriers', value: -18, sign: -1 },
    { name: 'Model Portability', value: 18, sign: 1 },
    { name: 'API Lock-In', value: -18, sign: -1 },
    { name: 'Public Benchmarks', value: 15, sign: 1 },
    { name: 'Closed Standards', value: -15, sign: -1 },
    { name: 'Interoperability', value: 15, sign: 1 },
    { name: 'Compliance Bureaucracy', value: -15, sign: -1 }
  ];

  var BAND = {
    BULL: 0.0374,
    OUTER_BULL: 0.0935,
    TREBLE_IN: 0.582,
    TREBLE_OUT: 0.629,
    DOUBLE_IN: 0.953,
    DOUBLE_OUT: 1.0
  };

  var R = 0.40;          // scoring radius in metres (a showpiece-sized board)
  var CENTER_Y = 1.73;   // regulation board height to the bull
  var FACE_Z = 0.052;    // board face plane, in front of the panelled wall

  var BULL_VALUE = 10;
  var OUTER_BULL_VALUE = 5;

  var TAU = Math.PI * 2;
  var STEP = TAU / WEDGES.length;

  /* Wedge 0 is centred on 12 o'clock and they run clockwise. The canvas
   * painter and the hit test both use this one convention. */
  function wedgeIndexAt(dx, dy) {
    var a = Math.atan2(dx, dy);        // 0 at 12 o'clock, increasing clockwise
    if (a < 0) a += TAU;
    return Math.min(WEDGES.length - 1, Math.floor(a / STEP));
  }

  function angleOfWedge(i) { return (i + 0.5) * STEP; }

  /* Point at the centre of a wedge, as a fraction of R. Used by tests and
   * by the aim-assist so "wedge 4" means the same place everywhere. */
  function pointFor(i, r) {
    var a = angleOfWedge(i);
    var rad = (r === undefined ? 0.35 : r) * R;
    return { x: Math.sin(a) * rad, y: Math.cos(a) * rad };
  }

  /**
   * Score a landing point given as an offset in metres from the bull.
   * Returns { inBoard, band, name, wedge, wedgeValue, multiplier, value, text }
   */
  function evaluate(dx, dy) {
    var r = Math.sqrt(dx * dx + dy * dy) / R;
    // Anything beyond the double ring's outer edge is a miss.
    if (r > BAND.DOUBLE_OUT) {
      return {
        inBoard: false, band: 'miss', name: 'Off the board', wedge: -1,
        wedgeValue: 0, multiplier: 0, value: 0, text: 'Off the board'
      };
    }
    // The wedge face proper starts at the outer bull wire.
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
        inBoard: true, band: 'outer bull', name: 'Outer bull', wedge: -1,
        wedgeValue: OUTER_BULL_VALUE, multiplier: 1, value: OUTER_BULL_VALUE,
        text: 'Outer bull'
      };
    }
    return {
      inBoard: true, band: 'bull', name: 'Neutral bull', wedge: -1,
      wedgeValue: BULL_VALUE, multiplier: 1, value: BULL_VALUE,
      text: 'Neutral bull'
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
   * Deterministic noise helpers — same board every load, so screenshots
   * and tests are stable.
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
    if (THREE.SRGBColorSpace !== undefined) t.colorSpace = opts.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.anisotropy = opts.aniso || 4;
    t.needsUpdate = true;
    return t;
  }

  /* ------------------------------------------------------------------ *
   * Deterministic noise helpers — same board every load, so screenshots
   * and tests stay stable.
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
    t.anisotropy = opts.aniso || 4;
    t.needsUpdate = true;
    return t;
  }

  /* Dark mahogany: cathedral grain, quarter-sawn figure, satin sheen. */
  function mahoganyCanvas(seed, base, accent) {
    var S = 1024;
    var c = canvas2d(S, S), g = c.getContext('2d');
    var rand = rng(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);

    for (var b = 0; b < 26; b++) {
      var x = rand() * S, w = 26 + rand() * 120;
      var grad = g.createLinearGradient(x, 0, x + w, 0);
      var a = 0.03 + rand() * 0.06;
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, 'rgba(0,0,0,' + a.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - w / 2, 0, w, S);
    }

    for (var i = 0; i < 340; i++) {
      var sx = rand() * S;
      var amp = 3 + rand() * 16;
      var freq = 0.004 + rand() * 0.012;
      var phase = rand() * TAU;
      var light = rand() > 0.55;
      g.strokeStyle = light
        ? 'rgba(' + accent + ',' + (0.02 + rand() * 0.05).toFixed(3) + ')'
        : 'rgba(24,12,6,' + (0.05 + rand() * 0.13).toFixed(3) + ')';
      g.lineWidth = 0.6 + rand() * 2.4;
      g.beginPath();
      for (var y = 0; y <= S; y += 8) {
        var px = sx + Math.sin(y * freq + phase) * amp + Math.sin(y * freq * 3.7) * amp * 0.22;
        if (y === 0) g.moveTo(px, y); else g.lineTo(px, y);
      }
      g.stroke();
    }

    for (var k = 0; k < 5; k++) {
      var kx = rand() * S, ky = rand() * S, kr = 6 + rand() * 16;
      for (var ring = 0; ring < 7; ring++) {
        g.strokeStyle = 'rgba(20,10,4,' + (0.22 - ring * 0.025).toFixed(3) + ')';
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(kx, ky, kr + ring * 5, (kr + ring * 5) * 0.55, 0.4, 0, TAU);
        g.stroke();
      }
    }

    for (var p = 0; p < 9000; p++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,225,190,0.016)' : 'rgba(0,0,0,0.035)';
      g.fillRect(rand() * S, rand() * S, 1.4, 1.4);
    }
    return c;
  }

  /* Pebbled aniline leather for the club chairs and banquette. */
  function leatherCanvas(seed, base) {
    var S = 512;
    var c = canvas2d(S, S), g = c.getContext('2d');
    var rand = rng(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    for (var i = 0; i < 5200; i++) {
      g.beginPath();
      g.arc(rand() * S, rand() * S, 1 + rand() * 2.6, 0, TAU);
      g.fillStyle = rand() > 0.5 ? 'rgba(255,230,205,0.035)' : 'rgba(0,0,0,0.06)';
      g.fill();
    }
    for (var d = 0; d < 180; d++) {
      g.strokeStyle = 'rgba(0,0,0,0.07)';
      g.lineWidth = 0.7;
      g.beginPath();
      var x0 = rand() * S, y0 = rand() * S;
      g.moveTo(x0, y0);
      g.lineTo(x0 + (rand() - 0.5) * 42, y0 + (rand() - 0.5) * 42);
      g.stroke();
    }
    return c;
  }

  /* Woven wool rug with a deco medallion. */
  function rugCanvas() {
    var W = 1024, H = 680;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var rand = rng(4471);
    g.fillStyle = '#2a1e1b';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#3a2721';
    g.fillRect(40, 40, W - 80, H - 80);

    g.save();
    g.translate(W / 2, H / 2);
    for (var ring = 0; ring < 5; ring++) {
      g.beginPath();
      for (var a = 0; a <= 24; a++) {
        var ang = (a / 24) * TAU;
        var rr = (150 - ring * 26) * (1 + 0.16 * Math.cos(ang * 8));
        var px = Math.cos(ang) * rr, py = Math.sin(ang) * rr * 0.62;
        if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.strokeStyle = ring % 2 ? 'rgba(196,160,96,0.5)' : 'rgba(122,64,50,0.7)';
      g.lineWidth = ring % 2 ? 2 : 5;
      g.stroke();
    }
    g.restore();

    g.strokeStyle = 'rgba(196,160,96,0.55)';
    g.lineWidth = 6;
    g.strokeRect(58, 58, W - 116, H - 116);
    g.strokeStyle = 'rgba(122,64,50,0.65)';
    g.lineWidth = 2;
    g.strokeRect(74, 74, W - 148, H - 148);

    [[90, 90], [W - 90, 90], [90, H - 90], [W - 90, H - 90]].forEach(function (pt) {
      g.save(); g.translate(pt[0], pt[1]);
      for (var i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2);
        g.beginPath();
        g.moveTo(0, 0); g.lineTo(46, 0); g.lineTo(46, 12); g.lineTo(12, 12); g.lineTo(12, 46);
        g.closePath();
        g.fillStyle = 'rgba(196,160,96,0.34)';
        g.fill();
      }
      g.restore();
    });

    for (var i2 = 0; i2 < 42000; i2++) {
      g.fillStyle = rand() > 0.5 ? 'rgba(255,240,214,0.03)' : 'rgba(0,0,0,0.06)';
      g.fillRect(rand() * W, rand() * H, 1.5, 1.5);
    }
    return c;
  }

  /* Night skyline behind the rain-streaked glass. */
  function skylineCanvas() {
    var W = 1434, H = 716;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var rand = rng(90210);

    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#070a12');
    sky.addColorStop(0.45, '#0d1526');
    sky.addColorStop(0.72, '#1d2436');
    sky.addColorStop(1, '#2a2530');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);

    var haze = g.createRadialGradient(W * 0.62, H * 0.86, 20, W * 0.62, H * 0.86, W * 0.55);
    haze.addColorStop(0, 'rgba(255,168,92,0.28)');
    haze.addColorStop(0.4, 'rgba(180,110,70,0.1)');
    haze.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = haze;
    g.fillRect(0, 0, W, H);

    var layers = [
      { n: 30, hMin: 0.1, hMax: 0.34, fill: '#111722', lit: 0.05, wMin: 26, wMax: 70 },
      { n: 24, hMin: 0.16, hMax: 0.5, fill: '#0b1018', lit: 0.12, wMin: 30, wMax: 86 },
      { n: 16, hMin: 0.24, hMax: 0.72, fill: '#05080e', lit: 0.2, wMin: 40, wMax: 104 }
    ];
    layers.forEach(function (L, li) {
      for (var i = 0; i < L.n; i++) {
        var w = L.wMin + rand() * (L.wMax - L.wMin);
        var x = rand() * (W + 120) - 60;
        var h = H * (L.hMin + rand() * (L.hMax - L.hMin));
        var y = H * 0.99 - h;
        g.fillStyle = L.fill;
        g.fillRect(x, y, w, h);
        if (rand() > 0.7) g.fillRect(x + w * 0.35, y - 14 - rand() * 22, w * 0.3, 40);
        if (rand() > 0.85) {
          g.fillStyle = '#05080e';
          g.fillRect(x + w * 0.5 - 1.5, y - 40 - rand() * 40, 3, 60);
        }
        var cols = Math.max(2, Math.floor(w / 13));
        var rows = Math.max(3, Math.floor(h / 17));
        for (var cx = 0; cx < cols; cx++) {
          for (var cy = 0; cy < rows; cy++) {
            if (rand() > L.lit) continue;
            g.fillStyle = rand() > 0.78
              ? 'rgba(150,205,255,' + (0.35 + rand() * 0.5).toFixed(2) + ')'
              : 'rgba(255,' + (190 + Math.floor(rand() * 45)) + ',' + (120 + Math.floor(rand() * 60)) + ',' +
                (0.32 + rand() * 0.55).toFixed(2) + ')';
            g.fillRect(x + 4 + cx * (w - 8) / cols, y + 6 + cy * (h - 10) / rows, 4.5, 4.5);
          }
        }
      }
      if (li < 2) {
        g.fillStyle = 'rgba(120,140,180,0.05)';
        g.fillRect(0, 0, W, H);
      }
    });

    for (var b = 0; b < 14; b++) {
      var bx = rand() * W, by = H * (0.18 + rand() * 0.34);
      var gr = g.createRadialGradient(bx, by, 0, bx, by, 9);
      gr.addColorStop(0, 'rgba(255,90,80,0.95)');
      gr.addColorStop(1, 'rgba(255,90,80,0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(bx, by, 9, 0, TAU); g.fill();
    }
    return c;
  }

  /* Rain: a transparent sheet of streaks and beaded droplets. */
  function rainCanvas() {
    var W = 512, H = 1024;
    var c = canvas2d(W, H), g = c.getContext('2d');
    var rand = rng(3311);
    g.clearRect(0, 0, W, H);

    for (var i = 0; i < 460; i++) {
      var x = rand() * W;
      var len = 12 + rand() * 120;
      var y = rand() * H;
      var alpha = 0.05 + rand() * 0.22;
      var grad = g.createLinearGradient(x, y, x, y + len);
      grad.addColorStop(0, 'rgba(214,232,255,0)');
      grad.addColorStop(0.45, 'rgba(214,232,255,' + alpha.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(214,232,255,0)');
      g.strokeStyle = grad;
      g.lineWidth = 0.7 + rand() * 1.7;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 5, y + len);
      g.stroke();
    }

    for (var d = 0; d < 620; d++) {
      var dx = rand() * W, dy = rand() * H, dr = 0.9 + rand() * 3.1;
      var dg = g.createRadialGradient(dx - dr * 0.3, dy - dr * 0.3, 0, dx, dy, dr);
      dg.addColorStop(0, 'rgba(235,245,255,' + (0.3 + rand() * 0.4).toFixed(2) + ')');
      dg.addColorStop(0.7, 'rgba(180,205,235,' + (0.12 + rand() * 0.2).toFixed(2) + ')');
      dg.addColorStop(1, 'rgba(160,190,225,0)');
      g.fillStyle = dg;
      g.beginPath(); g.arc(dx, dy, dr, 0, TAU); g.fill();
    }
    return c;
  }

  /* Equirectangular probe: small and cheap, but enough for real brass,
   * glass and lacquer reflections. */
  function envCanvas() {
    var W = 1024, H = 512;
    var c = canvas2d(W, H), g = c.getContext('2d');

    var base = g.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#120d09');
    base.addColorStop(0.42, '#241a13');
    base.addColorStop(0.52, '#2e2118');
    base.addColorStop(0.74, '#170f0a');
    base.addColorStop(1, '#0a0706');
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);

    [[0.18, 0.2, 150], [0.5, 0.12, 200], [0.82, 0.22, 130]].forEach(function (p) {
      var gr = g.createRadialGradient(p[0] * W, p[1] * H, 4, p[0] * W, p[1] * H, p[2]);
      gr.addColorStop(0, 'rgba(255,214,150,0.95)');
      gr.addColorStop(0.35, 'rgba(255,176,96,0.35)');
      gr.addColorStop(1, 'rgba(255,150,70,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });

    var cool = g.createLinearGradient(0.62 * W, 0, 0.98 * W, 0);
    cool.addColorStop(0, 'rgba(60,90,140,0)');
    cool.addColorStop(0.5, 'rgba(78,118,178,0.55)');
    cool.addColorStop(1, 'rgba(52,78,120,0)');
    g.fillStyle = cool;
    g.fillRect(0.62 * W, 0.18 * H, 0.36 * W, 0.44 * H);

    var rand = rng(6180);
    for (var i = 0; i < 90; i++) {
      g.fillStyle = 'rgba(255,196,128,' + (0.15 + rand() * 0.4).toFixed(2) + ')';
      g.fillRect((0.63 + rand() * 0.34) * W, (0.3 + rand() * 0.3) * H, 2, 2);
    }
    return c;
  }

  /* The framed plaque: a drawn caricature, deliberately not a photograph. */
  function portraitCanvas() {
    var W = 760, H = 950;
    var c = canvas2d(W, H), g = c.getContext('2d');

    g.fillStyle = '#1d1712';
    g.fillRect(0, 0, W, H);
    var glow = g.createRadialGradient(W * 0.5, H * 0.42, 30, W * 0.5, H * 0.5, W * 0.78);
    glow.addColorStop(0, '#3b2f22');
    glow.addColorStop(0.55, '#241c15');
    glow.addColorStop(1, '#140f0b');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);

    g.save();
    g.strokeStyle = 'rgba(214,184,120,0.07)';
    g.lineWidth = 1;
    for (var hx = -H; hx < W; hx += 7) {
      g.beginPath(); g.moveTo(hx, 0); g.lineTo(hx + H, H); g.stroke();
    }
    g.restore();

    var cx = W * 0.5, cy = H * 0.44;

    // laurel of circuit traces — a nod to the subject, explicitly not a target
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = 'rgba(214,184,120,0.4)';
    g.lineWidth = 2.2;
    for (var side = -1; side <= 1; side += 2) {
      g.beginPath();
      g.arc(0, 0, 232, side > 0 ? -1.15 : Math.PI + 1.15, side > 0 ? 1.25 : Math.PI - 1.25, false);
      g.stroke();
      for (var i = 0; i < 11; i++) {
        var t = -1.05 + i * 0.215;
        var px = Math.cos(t) * 232 * side, py = Math.sin(t) * 232;
        g.beginPath(); g.moveTo(px, py); g.lineTo(px * 0.86, py * 0.86); g.stroke();
        g.beginPath(); g.arc(px * 0.9, py * 0.9, 3.2, 0, TAU);
        g.fillStyle = 'rgba(214,184,120,0.62)'; g.fill();
      }
    }
    g.restore();

    // suit: flat graphic shapes so the whole plaque reads as drawn
    g.fillStyle = '#12100e';
    g.beginPath();
    g.moveTo(cx - 210, H * 0.80);
    g.quadraticCurveTo(cx - 160, H * 0.60, cx - 58, H * 0.575);
    g.lineTo(cx + 58, H * 0.575);
    g.quadraticCurveTo(cx + 160, H * 0.60, cx + 210, H * 0.80);
    g.closePath();
    g.fill();

    g.fillStyle = '#cdbfa6';
    g.beginPath();
    g.moveTo(cx - 46, H * 0.578); g.lineTo(cx, H * 0.70); g.lineTo(cx + 46, H * 0.578);
    g.closePath(); g.fill();

    g.strokeStyle = 'rgba(214,184,120,0.35)';
    g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(cx - 58, H * 0.582); g.lineTo(cx - 12, H * 0.72); g.stroke();
    g.beginPath(); g.moveTo(cx + 58, H * 0.582); g.lineTo(cx + 12, H * 0.72); g.stroke();

    g.fillStyle = '#a8876a';
    g.fillRect(cx - 27, H * 0.495, 54, H * 0.09);

    g.fillStyle = '#b8977a';
    g.beginPath(); g.ellipse(cx, cy, 74, 92, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(60,38,24,0.35)';
    g.beginPath(); g.ellipse(cx + 16, cy + 24, 52, 66, 0.12, 0, TAU); g.fill();

    g.fillStyle = '#33241a';
    g.beginPath(); g.ellipse(cx, cy - 62, 78, 46, 0, Math.PI, TAU); g.fill();
    g.beginPath(); g.ellipse(cx - 66, cy - 26, 18, 34, -0.2, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(cx + 66, cy - 26, 18, 34, 0.2, 0, TAU); g.fill();

    g.strokeStyle = '#2a2018';
    g.lineWidth = 5;
    g.beginPath(); g.arc(cx - 33, cy - 6, 27, 0, TAU); g.stroke();
    g.beginPath(); g.arc(cx + 33, cy - 6, 27, 0, TAU); g.stroke();
    g.beginPath(); g.moveTo(cx - 6, cy - 6); g.lineTo(cx + 6, cy - 6); g.stroke();
    g.beginPath(); g.moveTo(cx - 60, cy - 10); g.lineTo(cx - 76, cy - 16); g.stroke();
    g.beginPath(); g.moveTo(cx + 60, cy - 10); g.lineTo(cx + 76, cy - 16); g.stroke();

    g.fillStyle = 'rgba(255,240,205,0.16)';
    g.beginPath(); g.arc(cx - 26, cy - 14, 11, 0, TAU); g.fill();
    g.beginPath(); g.arc(cx + 40, cy - 14, 11, 0, TAU); g.fill();

    g.fillStyle = '#1a1310';
    g.beginPath(); g.arc(cx - 33, cy - 5, 3.6, 0, TAU); g.fill();
    g.beginPath(); g.arc(cx + 33, cy - 5, 3.6, 0, TAU); g.fill();

    g.strokeStyle = 'rgba(40,26,16,0.8)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx - 52, cy - 34); g.lineTo(cx - 16, cy - 38); g.stroke();
    g.beginPath(); g.moveTo(cx + 16, cy - 38); g.lineTo(cx + 52, cy - 34); g.stroke();
    g.beginPath(); g.moveTo(cx - 17, cy + 42); g.quadraticCurveTo(cx, cy + 50, cx + 17, cy + 42); g.stroke();

    g.textAlign = 'center';
    g.fillStyle = '#e8cfa0';
    g.font = 'bold 34px Georgia, serif';
    g.fillText('PERSON OF THE YEAR', cx, 60);
    g.fillStyle = 'rgba(232,207,160,0.72)';
    g.font = '20px Georgia, serif';
    g.fillText('DECEMBER 10, 2026', cx, 88);

    g.fillStyle = '#f0dcb4';
    g.font = 'bold 42px Georgia, serif';
    g.fillText('DARIO AMODEI', cx, H - 74);
    g.fillStyle = 'rgba(214,184,120,0.66)';
    g.font = 'italic 19px Georgia, serif';
    g.fillText('drawn caricature · not a photograph', cx, H - 42);
    g.fillStyle = 'rgba(214,184,120,0.45)';
    g.font = 'bold 15px system-ui, sans-serif';
    g.fillText('SATIRICAL ILLUSTRATION', cx, H - 16);

    return c;
  }

  /* Brass-framed card listing the twelve wedges, hung beside the board. */
  function legendCanvas() {
    var W = 620, H = 900;
    var c = canvas2d(W, H), g = c.getContext('2d');
    g.fillStyle = '#16110d';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(214,184,120,0.5)';
    g.lineWidth = 3;
    g.strokeRect(18, 18, W - 36, H - 36);

    g.textAlign = 'center';
    g.fillStyle = '#e8cfa0';
    g.font = 'bold 30px Georgia, serif';
    g.fillText('THE BOARD', W / 2, 68);
    g.fillStyle = 'rgba(214,184,120,0.6)';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillText('OPEN FRONTIER GREEN · GATEKEEPING OXBLOOD', W / 2, 96);

    var y = 150;
    WEDGES.forEach(function (w) {
      var good = w.sign > 0;
      g.fillStyle = good ? '#2f3f33' : '#6d2f27';
      g.fillRect(50, y - 15, 20, 20);
      g.strokeStyle = 'rgba(214,184,120,0.4)';
      g.lineWidth = 1.4;
      g.strokeRect(50, y - 15, 20, 20);

      g.textAlign = 'left';
      g.fillStyle = '#efe3cd';
      g.font = '21px Georgia, serif';
      g.fillText(w.name, 86, y);

      g.textAlign = 'right';
      g.fillStyle = good ? '#a8d7b1' : '#f0a08f';
      g.font = 'bold 21px system-ui, sans-serif';
      g.fillText((good ? '+' : '') + w.value, W - 52, y);

      g.strokeStyle = 'rgba(214,184,120,0.13)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(50, y + 16); g.lineTo(W - 50, y + 16); g.stroke();
      y += 56;
    });

    g.textAlign = 'center';
    g.fillStyle = 'rgba(214,184,120,0.55)';
    g.font = 'bold 14px system-ui, sans-serif';
    g.fillText('GOLD TREBLE RING ×3 · DOUBLE RING ×2', W / 2, H - 40);
    return c;
  }

  /* Sisal scoring face. The canvas square is the board's bounding box, so
   * radiusFraction * (S/2) maps exactly onto the geometry's radius. */
  function boardFaceCanvas(S) {
    var c = canvas2d(S, S), g = c.getContext('2d');
    var C = S / 2, Rp = C;
    var rand = rng(80531);

    g.fillStyle = '#0d0c0a';
    g.fillRect(0, 0, S, S);

    function bandArc(i, innerF, outerF, fill) {
      var a0 = -Math.PI / 2 + i * STEP;
      var a1 = a0 + STEP;
      g.beginPath();
      g.arc(C, C, outerF * Rp, a0, a1);
      g.arc(C, C, innerF * Rp, a1, a0, true);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    }

    var POS = ['#2f4034', '#28362c'];
    var NEG = ['#71302a', '#5f2822'];
    var TRB = ['#8b7140', '#7c6538'];

    for (var i = 0; i < WEDGES.length; i++) {
      var good = WEDGES[i].sign > 0;
      var single = good ? POS[i % 2] : NEG[i % 2];
      var gold = TRB[i % 2];
      bandArc(i, BAND.OUTER_BULL, BAND.TREBLE_IN, single);
      bandArc(i, BAND.TREBLE_IN, BAND.TREBLE_OUT, gold);
      bandArc(i, BAND.TREBLE_OUT, BAND.DOUBLE_IN, single);
      bandArc(i, BAND.DOUBLE_IN, BAND.DOUBLE_OUT, gold);
    }

    g.beginPath(); g.arc(C, C, BAND.OUTER_BULL * Rp, 0, TAU);
    g.fillStyle = '#2f4034'; g.fill();
    g.beginPath(); g.arc(C, C, BAND.BULL * Rp, 0, TAU);
    g.fillStyle = '#8e3a30'; g.fill();

    for (var f = 0; f < 34000; f++) {
      var ang = rand() * TAU;
      var rad = Math.sqrt(rand()) * Rp;
      g.fillStyle = rand() > 0.5 ? 'rgba(255,248,225,0.05)' : 'rgba(0,0,0,0.075)';
      g.fillRect(C + Math.cos(ang) * rad, C + Math.sin(ang) * rad, 1.4, 2.2);
    }
    for (var w = 0; w < 150; w++) {
      g.strokeStyle = 'rgba(0,0,0,0.045)';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(C, C, (w / 150) * Rp, 0, TAU);
      g.stroke();
    }

    WEDGES.forEach(function (wd, i2) {
      var a = angleOfWedge(i2);
      var flip = Math.sin(a) < 0;
      g.save();
      g.translate(C, C);
      g.rotate(a - Math.PI / 2 + (flip ? Math.PI : 0));
      g.textAlign = 'center';
      g.textBaseline = 'middle';

      var words = wd.name.toUpperCase().split(' ');
      var lines = [], line = '';
      words.forEach(function (word) {
        if ((line + ' ' + word).trim().length > 11 && line) { lines.push(line); line = word; }
        else line = (line ? line + ' ' : '') + word;
      });
      if (line) lines.push(line);

      var nameR = (flip ? -1 : 1) * 0.775 * Rp;
      g.fillStyle = 'rgba(248,240,222,0.94)';
      g.font = 'bold ' + Math.round(S * 0.0175) + 'px Georgia, serif';
      lines.forEach(function (ln, j) {
        g.fillText(ln, nameR, (j - (lines.length - 1) / 2) * S * 0.021);
      });

      var valR = (flip ? -1 : 1) * 0.345 * Rp;
      g.fillStyle = wd.sign > 0 ? 'rgba(196,238,205,0.95)' : 'rgba(255,196,182,0.95)';
      g.font = 'bold ' + Math.round(S * 0.0245) + 'px system-ui, sans-serif';
      g.fillText((wd.sign > 0 ? '+' : '') + wd.value, valR, 0);
      g.restore();
    });

    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(18,14,11,0.85)';
    g.font = 'bold ' + Math.round(S * 0.016) + 'px system-ui, sans-serif';
    g.fillText('10', C, C);

    var vg = g.createRadialGradient(C, C, Rp * 0.28, C, C, Rp);
    vg.addColorStop(0, 'rgba(255,214,160,0.05)');
    vg.addColorStop(0.72, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = vg;
    g.beginPath(); g.arc(C, C, Rp, 0, TAU); g.fill();

    return c;
  }

  /* ------------------------------------------------------------------ *
   * Scene assembly
   * ------------------------------------------------------------------ */
  function build(THREE, renderer, opts) {
    opts = opts || {};
    var reduce = !!opts.reducedMotion;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0806);
    scene.fog = new THREE.FogExp2(0x0b0806, 0.048);

    var camera = new THREE.PerspectiveCamera(37, 1.6, 0.05, 60);

    /* ---- image-based lighting --------------------------------------- */
    var pmrem = new THREE.PMREMGenerator(renderer);
    var envSrc = tex(THREE, envCanvas());
    envSrc.mapping = THREE.EquirectangularReflectionMapping;
    var envRT = pmrem.fromEquirectangular(envSrc);
    scene.environment = envRT.texture;
    if (THREE.SRGBColorSpace !== undefined) envRT.texture.colorSpace = THREE.SRGBColorSpace;
    envSrc.dispose();
    pmrem.dispose();

    /* ---- camera rig ---------------------------------------------------
     * Two framed shots: a wide establishing view of the lounge (used for
     * the title poster and the round transitions) and the aimed view the
     * player actually throws from. */
    var SHOT = {
      wide: { pos: new THREE.Vector3(1.62, 1.50, 3.55), target: new THREE.Vector3(-0.34, 1.56, 0), fov: 54 },
      aim: { pos: new THREE.Vector3(0, 1.72, 2.42), target: new THREE.Vector3(0, CENTER_Y, 0), fov: 41 }
    };
    var view = 1;                                  // 1 = aim
    var camTarget = new THREE.Vector3().copy(SHOT.aim.target);
    camera.position.copy(SHOT.aim.pos);
    camera.lookAt(SHOT.aim.target);

    /* ---- lighting ----------------------------------------------------
     * Physically-scaled for a 1 unit = 1 metre room: intensity is in
     * candela, so illuminance falls off as 1/d^decay. These values were
     * tuned against screenshots rather than guessed. */
    scene.add(new THREE.HemisphereLight(0x3a2a1c, 0x080605, 0.45));

    // warm key wash on the board, the only shadow caster
    var key = new THREE.SpotLight(0xffd9a4, 15, 11, 0.60, 0.75, 1.4);
    key.position.set(0.15, 2.86, 1.20);
    key.target.position.set(0, CENTER_Y, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 8;
    key.shadow.bias = -0.0012;
    key.shadow.radius = 3;
    scene.add(key, key.target);

    // warm pendant over the oche
    var pendant = new THREE.PointLight(0xffb978, 9, 7.5, 2);
    pendant.position.set(0, 2.88, 0.95);
    scene.add(pendant);

    // brass sconces either side of the board
    [-2.05, 2.05].forEach(function (x) {
      var s = new THREE.PointLight(0xffa855, 4, 5.0, 2);
      s.position.set(x, 2.34, 0.30);
      scene.add(s);
    });

    // cold spill from the window, plus a rim light from behind
    var windowFill = new THREE.PointLight(0x8fb4e8, 7, 8, 2);
    windowFill.position.set(2.15, 1.95, 1.05);
    scene.add(windowFill);

    var rim = new THREE.DirectionalLight(0x9db6dd, 0.45);
    rim.position.set(2.4, 2.6, -1.6);
    scene.add(rim);

    var floorBounce = new THREE.PointLight(0x6b4a2c, 3, 6, 2);
    floorBounce.position.set(-1.4, 0.35, 1.6);
    scene.add(floorBounce);

    /* ---- shared materials -------------------------------------------- */
    var M = {};
    M.wallWood = new THREE.MeshStandardMaterial({
      color: 0x6d4a33, roughness: 0.58, metalness: 0.02,
      map: tex(THREE, mahoganyCanvas(11, '#4b3124', '255,214,168'), { repeat: [2.2, 1.1], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 8 })
    });
    M.panelWood = new THREE.MeshStandardMaterial({
      color: 0x7b5639, roughness: 0.44, metalness: 0.02,
      map: tex(THREE, mahoganyCanvas(29, '#573a28', '255,214,168'), { repeat: [1, 1], aniso: 8 })
    });
    M.floor = new THREE.MeshStandardMaterial({
      color: 0x3d2a1d, roughness: 0.32, metalness: 0.05,
      map: tex(THREE, mahoganyCanvas(77, '#33231a', '255,206,160'), { repeat: [4, 4], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 8 })
    });
    M.brass = new THREE.MeshStandardMaterial({ color: 0xc9a460, roughness: 0.24, metalness: 1.0 });
    M.darkBrass = new THREE.MeshStandardMaterial({ color: 0x8a6c38, roughness: 0.42, metalness: 1.0 });
    M.leather = new THREE.MeshStandardMaterial({
      color: 0x3a2620, roughness: 0.62, metalness: 0.0,
      map: tex(THREE, leatherCanvas(311, '#3a2620'), { repeat: [2, 2], wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })
    });
    M.black = new THREE.MeshStandardMaterial({ color: 0x0e0d0b, roughness: 0.85 });
    M.steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.18, metalness: 1.0 });
    M.glass = new THREE.MeshPhysicalMaterial({
      color: 0xdfeaf6, roughness: 0.05, metalness: 0.0,
      transparent: true, opacity: 0.16, transmission: 0.0,
      envMapIntensity: 1.6, side: THREE.DoubleSide
    });

    var root = new THREE.Group();
    scene.add(root);

    function mesh(geo, mat, x, y, z) {
      var m = new THREE.Mesh(geo, mat);
      if (x !== undefined) m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }

    /* ---- room shell -------------------------------------------------- */
    var ROOM = { w: 7.8, d: 6.0, h: 3.2 };

    // floor + rug + ceiling
    var floor = mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), M.floor, 0, 0, ROOM.d / 2 - 0.1);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    root.add(floor);

    var rug = mesh(new THREE.PlaneGeometry(4.6, 3.0),
      new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0,
        map: tex(THREE, rugCanvas(), { aniso: 8 }) }), 0, 0.012, 1.85);
    rug.rotation.x = -Math.PI / 2;
    rug.castShadow = false;
    root.add(rug);

    var ceiling = mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d),
      new THREE.MeshStandardMaterial({ color: 0x211913, roughness: 0.95 }), 0, ROOM.h, ROOM.d / 2 - 0.1);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.castShadow = false;
    root.add(ceiling);

    // back wall (the board wall) and both side walls
    var backWall = mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), M.wallWood, 0, ROOM.h / 2, 0);
    backWall.castShadow = false;
    root.add(backWall);

    [-1, 1].forEach(function (s) {
      var side = mesh(new THREE.PlaneGeometry(ROOM.d, ROOM.h), M.wallWood, s * ROOM.w / 2, ROOM.h / 2, ROOM.d / 2 - 0.1);
      side.rotation.y = -s * Math.PI / 2;
      side.castShadow = false;
      root.add(side);
    });

    // raised panelling: stiles, rails, chair rail, baseboard, crown
    var stileGeo = new THREE.BoxGeometry(0.045, 1.95, 0.035);
    for (var px = -3.42; px <= 3.42; px += 0.57) {
      if (Math.abs(px) < 0.5) continue;                    // leave the board bay clear
      var stile = mesh(stileGeo, M.panelWood, px, 2.06, 0.018);
      root.add(stile);
    }
    root.add(mesh(new THREE.BoxGeometry(ROOM.w, 0.075, 0.055), M.panelWood, 0, 1.06, 0.024));
    root.add(mesh(new THREE.BoxGeometry(ROOM.w, 0.055, 0.045), M.darkBrass, 0, 1.11, 0.03));
    root.add(mesh(new THREE.BoxGeometry(ROOM.w, 0.045, 0.04), M.panelWood, 0, 3.02, 0.02));
    root.add(mesh(new THREE.BoxGeometry(ROOM.w, 0.14, 0.055), M.panelWood, 0, 3.13, 0.026));
    root.add(mesh(new THREE.BoxGeometry(ROOM.w, 0.17, 0.06), M.black, 0, 0.085, 0.028));

    // darker wainscot field below the chair rail
    var wainscot = mesh(new THREE.PlaneGeometry(ROOM.w, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7 }), 0, 0.53, 0.006);
    wainscot.castShadow = false;
    root.add(wainscot);

    /* ---- rain-streaked window ---------------------------------------- */
    var WIN = { x0: 1.02, x1: 3.30, y0: 0.92, y1: 2.86 };
    var winW = WIN.x1 - WIN.x0, winH = WIN.y1 - WIN.y0;
    var winCx = (WIN.x0 + WIN.x1) / 2, winCy = (WIN.y0 + WIN.y1) / 2;

    // revealed opening — recessed behind the glass so it never occludes the skyline
    root.add(mesh(new THREE.BoxGeometry(winW + 0.16, winH + 0.16, 0.10), M.black, winCx, winCy, -0.04));

    var skyTex = tex(THREE, skylineCanvas(), { aniso: 8 });
    var sky = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH),
      new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }));
    sky.position.set(winCx, winCy, 0.012);
    root.add(sky);

    var rainTex = tex(THREE, rainCanvas(), {
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, aniso: 4
    });
    rainTex.repeat.set(1.4, 1);
    var rainPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH),
      new THREE.MeshBasicMaterial({
        map: rainTex, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false
      }));
    rainPane.position.set(winCx, winCy, 0.072);
    root.add(rainPane);

    var glass = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), M.glass);
    glass.position.set(winCx, winCy, 0.086);
    root.add(glass);

    // mullions and frame
    root.add(mesh(new THREE.BoxGeometry(0.05, winH + 0.18, 0.08), M.panelWood, WIN.x0 - 0.03, winCy, 0.055));
    root.add(mesh(new THREE.BoxGeometry(0.05, winH + 0.18, 0.08), M.panelWood, WIN.x1 + 0.03, winCy, 0.055));
    root.add(mesh(new THREE.BoxGeometry(winW + 0.16, 0.055, 0.08), M.panelWood, winCx, WIN.y0 - 0.03, 0.055));
    root.add(mesh(new THREE.BoxGeometry(winW + 0.16, 0.055, 0.08), M.panelWood, winCx, WIN.y1 + 0.03, 0.055));
    root.add(mesh(new THREE.BoxGeometry(0.032, winH, 0.055), M.panelWood, winCx, winCy, 0.062));
    root.add(mesh(new THREE.BoxGeometry(winW, 0.032, 0.055), M.panelWood, winCx, winCy + 0.28, 0.062));
    root.add(mesh(new THREE.BoxGeometry(winW + 0.2, 0.045, 0.13), M.darkBrass, winCx, WIN.y0 - 0.09, 0.08));

    /* ---- pendant fixture over the oche -------------------------------- */
    root.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8), M.darkBrass, 0, 3.03, 0.95));
    var shade = mesh(new THREE.CylinderGeometry(0.16, 0.30, 0.22, 24, 1, true), M.darkBrass, 0, 2.84, 0.95);
    shade.material = new THREE.MeshStandardMaterial({
      color: 0x9c7c42, roughness: 0.32, metalness: 1, side: THREE.DoubleSide
    });
    root.add(shade);
    var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xffdcae, toneMapped: false }));
    bulb.position.set(0, 2.76, 0.95);
    root.add(bulb);

    // sconces flanking the board
    [-2.05, 2.05].forEach(function (sx) {
      root.add(mesh(new THREE.BoxGeometry(0.07, 0.3, 0.03), M.darkBrass, sx, 2.32, 0.03));
      var arm = mesh(new THREE.BoxGeometry(0.03, 0.03, 0.11), M.darkBrass, sx, 2.44, 0.09);
      root.add(arm);
      var sconceGlow = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0xffd9a8, toneMapped: false }));
      sconceGlow.position.set(sx, 2.44, 0.15);
      root.add(sconceGlow);
    });

    /* ---- the dartboard ------------------------------------------------ */
    var boardGroup = new THREE.Group();
    boardGroup.position.set(0, CENTER_Y, 0);
    root.add(boardGroup);

    // substrate sits *behind* the sisal face — keep its front cap clear of FACE_Z
    var substrate = mesh(new THREE.CylinderGeometry(R * 1.09, R * 1.09, 0.10, 96), M.black, 0, 0, -0.008);
    substrate.rotation.x = Math.PI / 2;
    boardGroup.add(substrate);

    var faceTex = tex(THREE, boardFaceCanvas(2048), { aniso: 16 });
    var face = new THREE.Mesh(new THREE.CircleGeometry(R, 140),
      new THREE.MeshStandardMaterial({
        map: faceTex, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.55
      }));
    face.position.set(0, 0, FACE_Z);
    face.receiveShadow = true;
    boardGroup.add(face);

    // metallic spider: concentric wires
    var wireMat = M.brass;
    var rings = [
      [BAND.DOUBLE_OUT, 0.0017],
      [BAND.DOUBLE_IN, 0.0014],
      [BAND.TREBLE_OUT, 0.0014],
      [BAND.TREBLE_IN, 0.0014],
      [BAND.OUTER_BULL, 0.0012],
      [BAND.BULL, 0.0011]
    ];
    rings.forEach(function (r) {
      var t = new THREE.Mesh(new THREE.TorusGeometry(r[0] * R, r[1], 8, 128), wireMat);
      t.position.set(0, 0, FACE_Z + 0.0016);
      boardGroup.add(t);
    });

    // radial wires at every wedge boundary
    var spokeLen = R - BAND.OUTER_BULL * R;
    var spokeGeo = new THREE.BoxGeometry(0.0017, spokeLen, 0.0042);
    for (var si = 0; si < WEDGES.length; si++) {
      var b = si * STEP;
      var spoke = new THREE.Mesh(spokeGeo, wireMat);
      spoke.position.set(
        Math.sin(b) * (R + BAND.OUTER_BULL * R) / 2,
        Math.cos(b) * (R + BAND.OUTER_BULL * R) / 2,
        FACE_Z + 0.0016
      );
      spoke.rotation.z = -b;
      boardGroup.add(spoke);
    }

    // brass rim + mahogany surround
    var trim = new THREE.Mesh(new THREE.TorusGeometry(R * 1.045, 0.0055, 10, 140), M.brass);
    trim.position.set(0, 0, FACE_Z + 0.004);
    boardGroup.add(trim);
    var surround = new THREE.Mesh(new THREE.TorusGeometry(R * 1.075, 0.024, 14, 140), M.panelWood);
    surround.position.set(0, 0, FACE_Z - 0.004);
    boardGroup.add(surround);

    // wedge highlight arc — snaps to whichever wedge is under the reticle
    var highlight = new THREE.Mesh(
      new THREE.RingGeometry(0.0015, R, 24, 1, 0, STEP),
      new THREE.MeshBasicMaterial({
        color: 0xffe6b4, transparent: true, opacity: 0.22,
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

    /* ---- brass title plate above the board ---------------------------- */
    function plateCanvas(line1, line2) {
      var c = canvas2d(900, 260), g = c.getContext('2d');
      var gr = g.createLinearGradient(0, 0, 0, 260);
      gr.addColorStop(0, '#a8853f');
      gr.addColorStop(0.5, '#d9bb7d');
      gr.addColorStop(1, '#8e6f34');
      g.fillStyle = gr;
      g.fillRect(0, 0, 900, 260);
      g.strokeStyle = 'rgba(52,36,14,0.72)';
      g.lineWidth = 6;
      g.strokeRect(16, 16, 868, 228);
      g.textAlign = 'center';
      g.fillStyle = '#2a1e0c';
      g.font = 'bold 40px Georgia, serif';
      g.fillText(line1, 450, 118);
      g.font = '500 26px system-ui, sans-serif';
      g.fillText(line2, 450, 172);
      return c;
    }
    var plate = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.208),
      new THREE.MeshStandardMaterial({
        map: tex(THREE, plateCanvas('THE ACCELERATIONIST INVITATIONAL', 'EST. MMXXVI · MEMBERS ONLY')),
        roughness: 0.34, metalness: 0.85, envMapIntensity: 1.2
      }));
    plate.position.set(0, 2.44, 0.014);
    root.add(plate);

    /* ---- framed satirical plaque (decor only, never a target) -------- */
    var PORT = { x: -1.06, y: 2.02, w: 0.42, h: 0.525 };
    var portFrame = mesh(new THREE.BoxGeometry(PORT.w + 0.072, PORT.h + 0.072, 0.045), M.brass, PORT.x, PORT.y, 0.014);
    root.add(portFrame);
    var portMatte = mesh(new THREE.BoxGeometry(PORT.w + 0.03, PORT.h + 0.03, 0.05), M.black, PORT.x, PORT.y, 0.016);
    root.add(portMatte);
    var portraitMesh = new THREE.Mesh(new THREE.PlaneGeometry(PORT.w, PORT.h),
      new THREE.MeshStandardMaterial({
        map: tex(THREE, portraitCanvas(), { aniso: 8 }),
        roughness: 0.52, metalness: 0.0, envMapIntensity: 0.5
      }));
    portraitMesh.position.set(PORT.x, PORT.y, 0.043);
    root.add(portraitMesh);
    var portGlass = new THREE.Mesh(new THREE.PlaneGeometry(PORT.w, PORT.h), M.glass);
    portGlass.position.set(PORT.x, PORT.y, 0.046);
    root.add(portGlass);
    // picture light
    var picLight = new THREE.SpotLight(0xffe0b0, 2.4, 2.2, 0.55, 0.9, 2);
    picLight.position.set(PORT.x, PORT.y + 0.44, 0.30);
    picLight.target.position.set(PORT.x, PORT.y, 0);
    root.add(picLight, picLight.target);

    /* ---- legend card beside the board -------------------------------- */
    var LEG = { x: -1.06, y: 1.30, w: 0.30, h: 0.435 };
    root.add(mesh(new THREE.BoxGeometry(LEG.w + 0.06, LEG.h + 0.06, 0.035), M.darkBrass, LEG.x, LEG.y, 0.012));
    var legendMesh = new THREE.Mesh(new THREE.PlaneGeometry(LEG.w, LEG.h),
      new THREE.MeshStandardMaterial({
        map: tex(THREE, legendCanvas(), { aniso: 8 }), roughness: 0.6, metalness: 0.0
      }));
    legendMesh.position.set(LEG.x, LEG.y, 0.032);
    root.add(legendMesh);

    /* ---- leather club chairs ----------------------------------------- */
    function clubChair(x, z, facing) {
      var g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = facing;

      g.add(mesh(new THREE.BoxGeometry(0.60, 0.30, 0.56), M.black, 0, 0.17, 0));
      var seat = mesh(new THREE.BoxGeometry(0.62, 0.16, 0.58), M.leather, 0, 0.40, 0.01);
      g.add(seat);

      var back = mesh(new THREE.BoxGeometry(0.62, 0.66, 0.15), M.leather, 0, 0.72, -0.24);
      back.rotation.x = -0.14;
      g.add(back);

      [-1, 1].forEach(function (s) {
        var arm = mesh(new THREE.BoxGeometry(0.11, 0.20, 0.58), M.leather, s * 0.255, 0.60, 0.01);
        g.add(arm);
        g.add(mesh(new THREE.BoxGeometry(0.07, 0.16, 0.07), M.darkBrass, s * 0.255, 0.13, 0.24));
        g.add(mesh(new THREE.BoxGeometry(0.07, 0.16, 0.07), M.darkBrass, s * 0.255, 0.13, -0.22));
      });
      root.add(g);
      return g;
    }
    clubChair(-2.55, 1.55, 0.75);
    clubChair(-2.85, 2.62, 0.95);

    /* ---- side table with a whiskey ----------------------------------- */
    var tbl = new THREE.Group();
    tbl.position.set(-1.86, 0, 2.06);
    var top = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.035, 40), M.panelWood, 0, 0.62, 0);
    top.receiveShadow = true;
    tbl.add(top);
    var tblRing = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.006, 8, 44), M.brass);
    tblRing.rotation.x = Math.PI / 2;
    tblRing.position.y = 0.638;
    tbl.add(tblRing);
    tbl.add(mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.60, 14), M.panelWood, 0, 0.31, 0));
    tbl.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.028, 32), M.panelWood, 0, 0.014, 0));
    tbl.add(mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.012, 32), M.brass, 0, 0.03, 0));
    root.add(tbl);

    // cut-crystal tumbler, amber pour, two lumps of ice
    var whiskey = new THREE.Group();
    whiskey.position.set(-1.86 + 0.075, 0.638, 2.06 + 0.055);
    var tumblerMat = new THREE.MeshPhysicalMaterial({
      color: 0xe8f2ff, roughness: 0.04, metalness: 0.0, transparent: true,
      opacity: 0.30, envMapIntensity: 2.2, side: THREE.DoubleSide
    });
    var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.033, 0.098, 28, 1, true), tumblerMat);
    cup.position.y = 0.049;
    whiskey.add(cup);
    var base = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.006, 28), tumblerMat);
    base.position.y = 0.003;
    whiskey.add(base);
    var pour = new THREE.Mesh(new THREE.CylinderGeometry(0.0345, 0.0295, 0.042, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0xa9611c, roughness: 0.08, metalness: 0.0, transparent: true,
        opacity: 0.86, envMapIntensity: 1.6
      }));
    pour.position.y = 0.026;
    whiskey.add(pour);
    [[0.011, 0.018, 0.012], [-0.013, 0.030, -0.006]].forEach(function (p) {
      var ice = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.019, 0.019),
        new THREE.MeshPhysicalMaterial({
          color: 0xeaf6ff, roughness: 0.02, metalness: 0, transparent: true,
          opacity: 0.5, envMapIntensity: 2
        }));
      ice.position.set(p[0], p[1], p[2]);
      ice.rotation.set(p[0] * 9, p[1] * 9, p[2] * 9);
      whiskey.add(ice);
    });
    root.add(whiskey);

    /* ---- credenza under the window ----------------------------------- */
    var cred = new THREE.Group();
    cred.position.set(2.38, 0, 0.30);
    cred.add(mesh(new THREE.BoxGeometry(1.90, 0.72, 0.44), M.panelWood, 0, 0.42, 0));
    cred.add(mesh(new THREE.BoxGeometry(1.96, 0.045, 0.50), M.darkBrass, 0, 0.80, 0));
    [-0.62, 0.62].forEach(function (dx) {
      cred.add(mesh(new THREE.BoxGeometry(0.012, 0.46, 0.02), M.darkBrass, dx, 0.42, 0.226));
      cred.add(mesh(new THREE.SphereGeometry(0.018, 12, 10), M.brass, dx + 0.09, 0.42, 0.23));
    });
    [[-0.30, 0.10, 0.30], [-0.12, 0.09, 0.33], [0.34, 0.085, 0.31]].forEach(function (b, bi) {
      var bottle = new THREE.Mesh(new THREE.CylinderGeometry(b[1], b[1], b[2], 18),
        new THREE.MeshPhysicalMaterial({
          color: bi === 1 ? 0x4a2b12 : 0x2c3f2a, roughness: 0.12, metalness: 0.0,
          transparent: true, opacity: 0.88, envMapIntensity: 1.6
        }));
      bottle.position.set(b[0], 0.82 + b[2] / 2, 0.02);
      cred.add(bottle);
      var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.10, 12),
        new THREE.MeshStandardMaterial({ color: 0x1c1a16, roughness: 0.3 }));
      neck.position.set(b[0], 0.82 + b[2] + 0.05, 0.02);
      cred.add(neck);
    });
    for (var gi = 0; gi < 3; gi++) {
      var gl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.021, 0.065, 18, 1, true),
        new THREE.MeshPhysicalMaterial({
          color: 0xe8f2ff, roughness: 0.05, transparent: true, opacity: 0.26,
          envMapIntensity: 2, side: THREE.DoubleSide
        }));
      gl.position.set(0.66 + gi * 0.09, 0.855, 0.10);
      cred.add(gl);
    }
    root.add(cred);

    /* ---- darts ------------------------------------------------------- */
    var flightMat = new THREE.MeshStandardMaterial({
      color: 0xd8483a, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide,
      emissive: 0x5a140d, emissiveIntensity: 0.8
    });
    var flightMatAlt = new THREE.MeshStandardMaterial({
      color: 0xe8c78a, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide,
      emissive: 0x50401e, emissiveIntensity: 0.7
    });
    var TIP_LEN = 0.026;
    var DART_SCALE = 1.32;

    function makeDart(alt) {
      var outer = new THREE.Group();
      var body = new THREE.Group();          // roll around the dart axis
      outer.add(body);

      var tip = new THREE.Mesh(new THREE.ConeGeometry(0.0018, 0.026, 10), M.steel);
      tip.rotation.x = Math.PI;
      tip.position.y = -0.013;
      body.add(tip);

      var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0044, 0.0050, 0.044, 14), M.brass);
      barrel.position.y = 0.022;
      barrel.castShadow = true;
      body.add(barrel);

      var knurl = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0048, 0.012, 14), M.darkBrass);
      knurl.position.y = 0.024;
      body.add(knurl);

      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0017, 0.0020, 0.032, 10),
        new THREE.MeshStandardMaterial({ color: 0x2f2a24, roughness: 0.4, metalness: 0.2 }));
      shaft.position.y = 0.058;
      body.add(shaft);

      var finGeo = new THREE.BoxGeometry(0.033, 0.038, 0.0011);
      for (var fi = 0; fi < 4; fi++) {
        var fin = new THREE.Mesh(finGeo, fi % 2 ? flightMat : (alt ? flightMatAlt : flightMat));
        fin.position.set(0.0165, 0.086, 0);
        fin.rotation.y = fi * Math.PI / 2;
        fin.castShadow = true;
        var pivot = new THREE.Group();
        pivot.rotation.y = 0;
        pivot.add(fin);
        body.add(pivot);
      }

      outer.rotation.x = Math.PI / 2;
      outer.scale.setScalar(DART_SCALE);   // legible on a dark board without looking cartoonish
      body.rotation.y = 0.5 + Math.random() * 0.8;
      return outer;
    }

    var dartsGroup = new THREE.Group();
    root.add(dartsGroup);
    var live = [];

    function spawnDart(dx, dy, rollSeed) {
      var d = makeDart(live.length % 2 === 1);
      if (rollSeed !== undefined) d.children[0].rotation.y = rollSeed;
      d.position.set(dx, CENTER_Y + dy, FACE_Z + TIP_LEN * DART_SCALE);
      d.userData.hit = { dx: dx, dy: dy };
      dartsGroup.add(d);
      live.push(d);
      return d;
    }

    function dartCount() { return live.length; }

    function clearDarts() {
      live.forEach(function (d) {
        dartsGroup.remove(d);
        d.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
        });
      });
      live.length = 0;
    }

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
        rainTex.offset.y = (-(t * 0.000035) % 1 + 1) % 1;
        rainTex.offset.x = Math.sin(t * 0.00006) * 0.02;
      }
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

    return {
      THREE: THREE,
      Model: Model,
      scene: scene, camera: camera, renderer: renderer,
      setView: setView, resize: resize, render: render,
      aimFromClient: aimFromClient, project: project,
      spawnDart: spawnDart, clearDarts: clearDarts, dartCount: dartCount,
      dartTipZ: FACE_Z + TIP_LEN * DART_SCALE,
      highlightWedge: highlightWedge, dispose: dispose,
      shot: SHOT, getView: function () { return view; }
    };
  }

  return { Model: Model, build: build };
})();

