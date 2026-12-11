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

  /* Ramp a greyscale portrait into an obsidian→cyan duotone and lay a scan
   * pattern over it, so the face reads as a cold instrument reading rather
   * than a photograph. */
  var DUOTONE = [
    [0.00, 2, 4, 7],
    [0.16, 4, 11, 16],
    [0.30, 6, 22, 32],
    [0.44, 9, 40, 56],
    [0.58, 14, 70, 94],
    [0.70, 24, 112, 142],
    [0.81, 44, 158, 188],
    [0.90, 92, 202, 226],
    [0.96, 156, 232, 246],
    [1.00, 214, 249, 255]
  ];

  function rampAt(l) {
    var i = 0;
    while (i < DUOTONE.length - 2 && l > DUOTONE[i + 1][0]) i++;
    var a = DUOTONE[i], b = DUOTONE[i + 1];
    var t = (l - a[0]) / (b[0] - a[0] || 1);
    t = Math.max(0, Math.min(1, t));
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }

  function duotoneScan(canvas, strength) {
    var g = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var img = g.getImageData(0, 0, w, h);
    var d = img.data;
    var k = strength === undefined ? 1 : strength;
    var n = w * h;
    var lum = new Float32Array(n);

    for (var i = 0, p = 0; i < n; i++, p += 4) {
      lum[i] = (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255;
    }

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        var p2 = idx * 4;
        var L = Math.pow(lum[idx], 1.34);

        /* cheap gradient: bright contours on the features make the portrait
         * read as a scanned surface rather than a painted face */
        var xm = x > 0 ? lum[idx - 1] : lum[idx];
        var xp = x < w - 1 ? lum[idx + 1] : lum[idx];
        var ym = y > 0 ? lum[idx - w] : lum[idx];
        var yp = y < h - 1 ? lum[idx + w] : lum[idx];
        var edge = Math.min(1, (Math.abs(xp - xm) + Math.abs(yp - ym)) * 3.4);

        var rgb = rampAt(L);
        var r0 = rgb[0] + edge * 92;
        var g0 = rgb[1] + edge * 128;
        var b0 = rgb[2] + edge * 132;

        d[p2] = Math.min(255, r0) * k + d[p2] * (1 - k);
        d[p2 + 1] = Math.min(255, g0) * k + d[p2 + 1] * (1 - k);
        d[p2 + 2] = Math.min(255, b0) * k + d[p2 + 2] * (1 - k);
        d[p2 + 3] = 255;
      }
    }

    for (var sy = 0; sy < h; sy++) {
      if (sy % 3 !== 0) continue;
      var row = sy * w * 4;
      for (var sx = 0; sx < w; sx++) {
        var pp = row + sx * 4;
        d[pp] *= 0.70; d[pp + 1] *= 0.78; d[pp + 2] *= 0.82;
      }
    }
    g.putImageData(img, 0, 0);
    return canvas;
  }

  /* ------------------------------------------------------------------ *
   * The portrait
   *
   * A composed, dignified stylised likeness: short curly hair, rounded
   * rectangular glasses, neutral expression. Drawn in greyscale, then ramped
   * into duotone by duotoneScan. Explicitly a caricature, never a photograph,
   * and never injured.
   * ------------------------------------------------------------------ */
  var FACE = {
    S: 1024,
    cx: 512,
    top: 100,       // crown
    chin: 800,
    browY: 380,
    eyeY: 414,
    noseY: 548,
    mouthY: 652,
    earY: 470,
    hairline: 186
  };

  function faceCanvas() {
    var S = FACE.S, cx = FACE.cx;
    var c = canvas2d(S, S), g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);

    function radial(x, y, r0, r1, inner, outer) {
      var gr = g.createRadialGradient(x, y, r0, x, y, r1);
      gr.addColorStop(0, inner);
      gr.addColorStop(1, outer);
      return gr;
    }

    /* --- shoulders and jacket ------------------------------------- */
    var jacket = g.createLinearGradient(0, 840, 0, S);
    jacket.addColorStop(0, '#2e2e2e');
    jacket.addColorStop(1, '#141414');
    g.fillStyle = jacket;
    g.beginPath();
    g.moveTo(cx - 470, S);
    g.bezierCurveTo(cx - 430, 900, cx - 260, 855, cx - 120, 838);
    g.lineTo(cx + 120, 838);
    g.bezierCurveTo(cx + 260, 855, cx + 430, 900, cx + 470, S);
    g.closePath();
    g.fill();

    // shirt collar
    g.fillStyle = '#d8d8d8';
    g.beginPath();
    g.moveTo(cx - 104, 840);
    g.lineTo(cx, 968);
    g.lineTo(cx + 104, 840);
    g.closePath();
    g.fill();

    // lapels
    g.strokeStyle = 'rgba(180,180,180,0.30)';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx - 122, 842); g.lineTo(cx - 26, 986); g.stroke();
    g.beginPath(); g.moveTo(cx + 122, 842); g.lineTo(cx + 26, 986); g.stroke();

    /* --- neck ------------------------------------------------------ */
    g.fillStyle = '#8f8f8f';
    g.beginPath();
    g.moveTo(cx - 108, 742);
    g.lineTo(cx - 96, 856);
    g.lineTo(cx + 96, 856);
    g.lineTo(cx + 108, 742);
    g.closePath();
    g.fill();
    g.fillStyle = radial(cx, 790, 20, 150, 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0)');
    g.fillRect(cx - 120, 740, 240, 120);

    /* --- head silhouette ------------------------------------------- */
    g.fillStyle = '#cfcfcf';
    g.beginPath();
    g.moveTo(cx, 108);
    g.bezierCurveTo(cx + 150, 108, cx + 236, 210, cx + 244, 388);
    g.bezierCurveTo(cx + 250, 520, cx + 226, 664, cx + 132, 754);
    g.bezierCurveTo(cx + 86, 796, cx + 36, 806, cx, 806);
    g.bezierCurveTo(cx - 36, 806, cx - 86, 796, cx - 132, 754);
    g.bezierCurveTo(cx - 226, 664, cx - 250, 520, cx - 244, 388);
    g.bezierCurveTo(cx - 236, 210, cx - 150, 108, cx, 108);
    g.closePath();
    g.fill();

    /* --- modelling: light from upper left, cold rim on the right --- */
    g.fillStyle = radial(cx - 70, 300, 30, 300, 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0)');
    g.fillRect(0, 0, S, S);
    // temple + cheek shadow (right)
    g.fillStyle = radial(cx + 210, 470, 20, 190, 'rgba(0,0,0,0.40)', 'rgba(0,0,0,0)');
    g.fillRect(0, 0, S, S);
    // temple + cheek shadow (left)
    g.fillStyle = radial(cx - 216, 470, 20, 170, 'rgba(0,0,0,0.34)', 'rgba(0,0,0,0)');
    g.fillRect(0, 0, S, S);
    // under-eye hollows
    g.fillStyle = radial(cx - 118, 470, 6, 78, 'rgba(0,0,0,0.32)', 'rgba(0,0,0,0)');
    g.fillRect(0, 0, S, S);
    g.fillStyle = radial(cx + 118, 470, 6, 78, 'rgba(0,0,0,0.32)', 'rgba(0,0,0,0)');
    g.fillRect(0, 0, S, S);
    // jaw + chin
    g.fillStyle = radial(cx, 760, 20, 170, 'rgba(0,0,0,0.34)', 'rgba(0,0,0,0)');
    g.fillRect(0, 0, S, S);
    // forehead
    g.fillStyle = radial(cx - 20, 250, 20, 190, 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0)');
    g.fillRect(0, 0, S, S);

    /* --- ears ------------------------------------------------------ */
    [-1, 1].forEach(function (s) {
      g.fillStyle = '#c4c4c4';
      g.beginPath();
      g.ellipse(cx + s * 240, FACE.earY, 30, 62, s * 0.12, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.42)';
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(cx + s * 240, FACE.earY, 15, 36, s * 0.12, 0, TAU);
      g.stroke();
    });

    /* --- hair: short, dense, curly -------------------------------- */
    g.fillStyle = '#2b2b2b';
    g.beginPath();
    g.moveTo(cx - 252, 452);
    g.bezierCurveTo(cx - 266, 246, cx - 172, 88, cx, 88);
    g.bezierCurveTo(cx + 172, 88, cx + 266, 246, cx + 252, 452);
    g.bezierCurveTo(cx + 244, 332, cx + 186, 244, cx + 116, 216);
    g.bezierCurveTo(cx + 58, 196, cx - 58, 196, cx - 116, 216);
    g.bezierCurveTo(cx - 186, 244, cx - 244, 332, cx - 252, 452);
    g.closePath();
    g.fill();

    // sideburns
    [-1, 1].forEach(function (s) {
      g.fillStyle = '#2f2f2f';
      g.beginPath();
      g.moveTo(cx + s * 232, 300);
      g.bezierCurveTo(cx + s * 248, 340, cx + s * 248, 380, cx + s * 236, 402);
      g.lineTo(cx + s * 216, 396);
      g.bezierCurveTo(cx + s * 226, 366, cx + s * 224, 330, cx + s * 212, 300);
      g.closePath();
      g.fill();
    });

    // curl clusters over the mass
    var curls = rng(77123);
    for (var ci = 0; ci < 150; ci++) {
      var ang = Math.PI * (1.06 + curls() * 0.88);
      var rad = 150 + curls() * 105;
      var hx = cx + Math.cos(ang) * rad * 1.0;
      var hy = 300 + Math.sin(ang) * rad * 0.96;
      if (hy > 430) continue;
      var tone = 26 + Math.floor(curls() * 46);
      g.fillStyle = 'rgba(' + tone + ',' + (tone + 2) + ',' + (tone + 6) + ',0.85)';
      g.beginPath();
      g.arc(hx, hy, 9 + curls() * 15, 0, TAU);
      g.fill();
    }

    /* --- brows ----------------------------------------------------- */
    g.strokeStyle = '#232323';
    g.lineWidth = 16;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx - 178, 372);
    g.quadraticCurveTo(cx - 122, 344, cx - 58, 364);
    g.stroke();
    g.beginPath();
    g.moveTo(cx + 58, 364);
    g.quadraticCurveTo(cx + 122, 344, cx + 178, 372);
    g.stroke();

    /* --- eyes ------------------------------------------------------ */
    [-1, 1].forEach(function (s) {
      var ex = cx + s * 118;
      g.fillStyle = '#ececec';
      g.beginPath();
      g.ellipse(ex, 406, 42, 21, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#2c2c2c';
      g.beginPath(); g.arc(ex, 406, 14, 0, TAU); g.fill();
      g.fillStyle = '#080808';
      g.beginPath(); g.arc(ex, 406, 6.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath(); g.arc(ex - 5, 400, 4, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(18,18,18,0.85)';
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(ex, 406, 42, 21, 0, Math.PI * 1.06, Math.PI * 1.94);
      g.stroke();
    });

    /* --- glasses: rounded rectangles, the most recognisable cue ----- */
    function roundRect(x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.lineTo(x + w - r, y);
      g.quadraticCurveTo(x + w, y, x + w, y + r);
      g.lineTo(x + w, y + h - r);
      g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      g.lineTo(x + r, y + h);
      g.quadraticCurveTo(x, y + h, x, y + h - r);
      g.lineTo(x, y + r);
      g.quadraticCurveTo(x, y, x + r, y);
      g.closePath();
    }
    g.fillStyle = 'rgba(140,170,188,0.13)';
    roundRect(cx - 200, 350, 164, 108, 30); g.fill();
    roundRect(cx + 36, 350, 164, 108, 30); g.fill();
    g.strokeStyle = '#181818';
    g.lineWidth = 12;
    roundRect(cx - 200, 350, 164, 108, 30); g.stroke();
    roundRect(cx + 36, 350, 164, 108, 30); g.stroke();
    g.lineWidth = 10;
    g.beginPath(); g.moveTo(cx - 38, 392); g.quadraticCurveTo(cx, 378, cx + 38, 392); g.stroke();
    g.beginPath(); g.moveTo(cx - 198, 392); g.lineTo(cx - 240, 386); g.stroke();
    g.beginPath(); g.moveTo(cx + 198, 392); g.lineTo(cx + 240, 386); g.stroke();
    // lens glint
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath(); g.ellipse(cx - 158, 380, 34, 16, -0.5, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(cx + 78, 380, 34, 16, -0.5, 0, TAU); g.fill();

    /* --- nose ------------------------------------------------------ */
    g.fillStyle = radial(cx + 18, 470, 4, 92, 'rgba(0,0,0,0.30)', 'rgba(0,0,0,0)');
    g.fillRect(0, 0, S, S);
    g.fillStyle = radial(cx - 16, 522, 2, 48, 'rgba(255,255,255,0.20)', 'rgba(255,255,255,0)');
    g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(0,0,0,0.26)';
    g.beginPath(); g.ellipse(cx - 48, 552, 22, 15, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(cx + 48, 552, 22, 15, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.62)';
    g.beginPath(); g.ellipse(cx - 36, 558, 10, 6, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(cx + 36, 558, 10, 6, 0, 0, TAU); g.fill();

    /* --- mouth: closed, level, composed ---------------------------- */
    g.strokeStyle = 'rgba(26,26,26,0.80)';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 76, 652); g.quadraticCurveTo(cx, 646, cx + 76, 652); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.13)';
    g.lineWidth = 8;
    g.beginPath(); g.moveTo(cx - 54, 668); g.quadraticCurveTo(cx, 674, cx + 54, 668); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.beginPath(); g.ellipse(cx, 618, 15, 9, 0, 0, TAU); g.fill();

    /* --- stubble --------------------------------------------------- */
    var stub = rng(31415);
    for (var si = 0; si < 3000; si++) {
      var ux = (stub() - 0.5) * 400;
      var uy = 600 + stub() * 190;
      if ((ux * ux) / (190 * 190) + ((uy - 700) * (uy - 700)) / (120 * 120) > 1) continue;
      g.fillStyle = 'rgba(0,0,0,' + (0.05 + stub() * 0.10).toFixed(3) + ')';
      g.fillRect(cx + ux, uy, 1.6, 1.6);
    }

    return c;
  }

  /* ------------------------------------------------------------------ *
   * The board face: portrait + targeting overlay + policy ring
   * ------------------------------------------------------------------ */
  function boardFaceCanvas(S) {
    var c = canvas2d(S, S), g = c.getContext('2d');
    var C = S / 2, Rp = C;

    g.fillStyle = '#04070a';
    g.fillRect(0, 0, S, S);

    /* the face, scaled to sit inside the policy ring and duotoned */
    var face = duotoneScan(faceCanvas());
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    var fs = S * 0.92, fo = (S - fs) / 2;
    g.drawImage(face, fo, fo - S * 0.01, fs, fs);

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

    /* --- policy ring labels ------------------------------------------ */
    WEDGES.forEach(function (wd, li) {
      var a = angleOfWedge(li);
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

      var nameR = (flip ? -1 : 1) * 0.788 * Rp;
      g.fillStyle = wd.sign > 0 ? 'rgba(206,246,255,0.97)' : 'rgba(255,198,206,0.97)';
      g.font = 'bold ' + Math.round(S * 0.0245) + 'px "Helvetica Neue", Arial, sans-serif';
      g.shadowColor = 'rgba(0,0,0,0.95)';
      g.shadowBlur = 14;
      lines.forEach(function (ln, j) {
        g.fillText(ln, nameR, (j - (lines.length - 1) / 2) * S * 0.0285);
      });

      var valR = (flip ? -1 : 1) * 0.352 * Rp;
      g.fillStyle = wd.sign > 0 ? 'rgba(150,240,255,0.96)' : 'rgba(255,120,138,0.96)';
      g.font = 'bold ' + Math.round(S * 0.030) + 'px ui-monospace, "SF Mono", Menlo, monospace';
      g.fillText((wd.sign > 0 ? '+' : '') + wd.value, valR, 0);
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

  /* ------------------------------------------------------------------ *
   * Scene assembly
   * ------------------------------------------------------------------ */
  function build(THREE, renderer, opts) {
    opts = opts || {};
    var reduce = !!opts.reducedMotion;

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030507);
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
      aim: { pos: new THREE.Vector3(0, 1.66, 2.60), target: new THREE.Vector3(0, CENTER_Y, 0), fov: 45 }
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

    var faceTex = tex(THREE, boardFaceCanvas(2048), { aniso: 16 });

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
    var DART_SCALE = 1.32;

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
      d.position.set(dx, CENTER_Y + dy, FACE_Z + TIP_LEN * DART_SCALE);
      d.userData.hit = { dx: dx, dy: dy };
      dartsGroup.add(d);
      live.push(d);
      return d;
    }

    function clearDarts() {
      live.forEach(function (d) {
        dartsGroup.remove(d);
        d.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      });
      live.length = 0;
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
