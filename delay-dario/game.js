/*
 * DELAY DARIO — game.js
 * Tournament rules, input, scoring feedback and audio.
 * The board model (wedges, bands, hit-testing) comes from delay-dario/lounge.js
 * so the painted board and the scorecard can never disagree.
 */
(function () {
  'use strict';

  var L = window.DelayDarioLounge;
  var M = L && L.Model;
  if (!M) return;

  var WEDGES = M.WEDGES;
  var DARTS_PER_ROUND = 5;
  var SWEET = 0.65;
  var GOAL_BONUS = 25;

  var ROUNDS = [
    { key: 'keynote', name: 'The Keynote', short: 'The Keynote', goal: 70, wobble: 0, powerTol: 0.20,
      brief: 'House lights down, teleprompter up. The room is already convinced; you just have to not miss.' },
    { key: 'hearing', name: 'The Congressional Hearing', short: 'The Hearing', goal: 95, wobble: 0.013, powerTol: 0.15,
      brief: 'C-SPAN is live, the reticle has started to drift, and someone keeps asking about the 2019 memo.' },
    { key: 'summit', name: 'The Regulatory Summit', short: 'The Summit', goal: 120, wobble: 0.026, powerTol: 0.11,
      brief: 'Six delegations, one target, no communiqué yet. Every throw becomes a negotiating position.' }
  ];

  /* Every line below is written parody, delivered by Calypso, the paddock
   * advisor: a fictional horse in a headset who has watched this race before.
   * None of it is attributed to, or a quotation from, any real person. The
   * target is a caricature and a policy scoreboard, not a person to be hurt. */
  var COMM = {
    open: '“Calypso here, paddock advisor. The board is a policy position wearing a face — throw at the argument, not the man.”',
    intro: [
      '“Round one, the keynote. Warm room, forgiving board, and a slide deck nobody will read. Mind the barn door.”',
      '“Round two, the hearing. The reticle drifts because the room keeps reframing the question.”',
      '“Round three, the summit. Six delegations, one target, and a communiqué with the nouns taken out.”'
    ],
    roundWin: [
      '“Objective met. Somebody in the back row is being promoted for a document they did not read.”',
      '“You cleared the hearing. Questions will be submitted in writing, which is where questions go to graze.”',
      '“Summit closed. The text is deliberately vague, which every delegation is calling a win.”'
    ],
    roundLoss: [
      '“Short of the goal. History will file this as a fireside chat with unusually good lighting.”',
      '“Missed the objective. Oversight has been extended, and the extension is the actual policy.”',
      '“Objective missed. The summit ends with a commitment to convene again, later, somewhere warmer.”'
    ],
    good: [
      '“Clean line. In this barn, straight is the only route nobody has filed a comment against.”',
      '“Through the open lane. An economist felt a disturbance and called it a market signal.”',
      '“That goes on a slide. The slide was written first; the throw was retrofitted.”',
      '“Textbook. Suspiciously textbook. Find out who wrote the textbook and audit their barn.”'
    ],
    great: [
      '“Treble. The gatekeeping bloc just dropped a quarter it had already spent.”',
      '“Triple ring, no compliance review. The review will be commissioned retroactively, on a Friday.”',
      '“That is regulatory arbitrage in a blazer. I have seen horses disqualified for less.”',
      '“Three times the value and twice the paperwork. Somebody is drafting a framework about that throw right now.”'
    ],
    bad: [
      '“Into the red. Somebody just found a structural reason to slow down, and the reason has a logo.”',
      '“That is a licensing regime, and it is now load-bearing infrastructure. Bad throw. Worse precedent.”',
      '“Capture. The room applauds, which is the part that should worry you.”',
      '“That throw filed a comment opposing itself, then asked for an extension to reply.”'
    ],
    bull: '“Dead centre. Man of the Year, right between the eyes. No injury — just a metaphor with a press pass.”',
    outer: '“Frontier Pass. Politically safe, which in this barn means nobody has to sign anything.”',
    miss: [
      '“Off the board. The wall is now a stakeholder and would like to be consulted on the next one.”',
      '“Wide. The monolith was asked for comment and declined, which is the healthiest behaviour in the room.”',
      '“Into the panelling. Staff will file that as an engagement opportunity with the wall.”'
    ],
    final: {
      ace: '“Photo finish and you took it. The frontier is open and the safety annex is two adjectives and a promise to reconvene.”',
      open: '“Strong card. Oversight will schedule a follow-up and forget to publish the minutes.”',
      meeting: '“The committee wants another meeting. It always wants another meeting, and the hay is getting cold.”',
      delay: '“Motion to delay, indefinitely. Seconded by everyone whose bonus depends on the delay. I have seen this race.”'
    }
  };

  function $(id) { return document.getElementById(id); }
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------------- audio: all synthesised, no assets ---------------- */
  var Audio = (function () {
    var ctx = null, master = null, noise = null, rainSrc = null;
    var on = true;
    /* Bounded record of what was actually played. The page is silent-by-default
     * in test harnesses, so this is how sound behaviour is asserted: a sound
     * that is muted must leave no trace here. */
    var events = [];
    function mark(name) {
      events.push(name);
      if (events.length > 64) events.shift();
    }

    function buildNoise() {
      var len = Math.floor(ctx.sampleRate);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    function ensure() {
      if (ctx) { if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} } return ctx; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        noise = buildNoise();
      } catch (e) { ctx = null; }
      return ctx;
    }

    function tone(freq, peak, decay, type, delay) {
      if (!on || !ensure()) return;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      o.connect(g); g.connect(master);
      var t = ctx.currentTime + (delay || 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.start(t); o.stop(t + decay + 0.02);
    }

    function burst(peak, decay, type, freq, q, sweepTo, delay) {
      if (!on || !ensure()) return;
      var src = ctx.createBufferSource();
      src.buffer = noise;
      var f = ctx.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq, ctx.currentTime + (delay || 0));
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + (delay || 0) + decay);
      f.Q.value = q || 1;
      var g = ctx.createGain();
      src.connect(f); f.connect(g); g.connect(master);
      var t = ctx.currentTime + (delay || 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      src.start(); src.stop(t + decay + 0.05);
    }

    return {
      resume: function () { ensure(); },
      isOn: function () { return on; },
      setEnabled: function (v) {
        on = !!v;
        if (on) { ensure(); this.startRain(); } else { this.stopRain(); }
      },
      startRain: function () {
        if (!on || !ensure() || rainSrc) return;
        try {
          var src = ctx.createBufferSource();
          src.buffer = noise; src.loop = true;
          var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
          var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 240;
          var g = ctx.createGain(); g.gain.value = 0.016;
          src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(master);
          src.start();
          rainSrc = src;
        } catch (e) {}
      },
      stopRain: function () {
        if (rainSrc) { try { rainSrc.stop(); } catch (e) {} rainSrc = null; }
      },
      whoosh: function () { if (!on) return; mark('whoosh'); burst(0.09, 0.20, 'bandpass', 420, 1.1, 2400); },
      thunk: function (hard) {
        if (!on || !ensure()) return;
        mark('thunk');
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(180, ctx.currentTime);
        o.frequency.exponentialRampToValueAtTime(72, ctx.currentTime + 0.14);
        o.connect(g); g.connect(master);
        var t = ctx.currentTime;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(hard ? 0.30 : 0.20, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.start(); o.stop(t + 0.24);
        burst(0.05, 0.09, 'lowpass', 900, 0.8);
      },
      tink: function () {
        if (!on) return;
        mark('tink');
        tone(2640, 0.05, 0.10, 'triangle'); tone(3960, 0.03, 0.07, 'sine', 0.01);
      },
      chordUp: function () {
        if (!on) return;
        mark('chordUp');
        [523.25, 659.25, 783.99].forEach(function (f, i) { tone(f, 0.075, 0.30, 'triangle', i * 0.055); });
      },
      chordDown: function () {
        if (!on) return;
        mark('chordDown');
        [392.0, 311.13, 246.94].forEach(function (f, i) { tone(f, 0.07, 0.32, 'triangle', i * 0.07); });
      },
      fanfare: function () {
        if (!on) return;
        mark('fanfare');
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.08, 0.45, 'triangle', i * 0.11); });
      },
      ui: function () { if (!on) return; mark('ui'); tone(660, 0.04, 0.07, 'square'); },

      /* Calypso. Synthesised, like everything else here: a bandpassed saw
       * with a fast tremolo gives the descending neigh, a lowpass noise
       * burst through a falling resonance gives the snort, and three damped
       * low tones give the hooves on the flags. */
      whinny: function () {
        if (!on || !ensure()) return;
        mark('whinny');
        var t = ctx.currentTime;
        var base = 560 + Math.random() * 90;
        var o = ctx.createOscillator();
        o.type = 'sawtooth';
        var formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.Q.value = 2.6;
        formant.frequency.setValueAtTime(880, t);
        formant.frequency.exponentialRampToValueAtTime(1560, t + 0.30);
        var body = ctx.createBiquadFilter();
        body.type = 'lowpass';
        body.frequency.value = 2400;
        var g = ctx.createGain();
        o.connect(formant); formant.connect(body); body.connect(g); g.connect(master);
        o.frequency.setValueAtTime(base, t);
        o.frequency.exponentialRampToValueAtTime(base * 1.42, t + 0.15);
        o.frequency.exponentialRampToValueAtTime(base * 0.58, t + 0.66);
        var lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(16, t);
        lfo.frequency.exponentialRampToValueAtTime(9, t + 0.66);
        var lfoGain = ctx.createGain();
        lfoGain.gain.value = 62;
        lfo.connect(lfoGain); lfoGain.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.135, t + 0.035);
        g.gain.exponentialRampToValueAtTime(0.075, t + 0.46);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.74);
        o.start(t); o.stop(t + 0.78);
        lfo.start(t); lfo.stop(t + 0.78);
        burst(0.045, 0.20, 'highpass', 1400, 0.7, undefined, 0.02);   // breath over the teeth
      },
      snort: function () {
        if (!on || !ensure()) return;
        mark('snort');
        burst(0.11, 0.24, 'bandpass', 700, 1.4, 300);
        tone(132, 0.05, 0.18, 'sawtooth');
      },
      hoof: function () {
        if (!on || !ensure()) return;
        mark('hoof');
        [0, 0.085, 0.185].forEach(function (d, i) {
          tone(104 - i * 9, 0.10, 0.09, 'triangle', d);
          burst(0.035, 0.05, 'lowpass', 520, 0.9, undefined, d);
        });
      },
      events: function () { return events.slice(); },
      clearEvents: function () { events.length = 0; },
      contextState: function () { return ctx ? ctx.state : 'none'; }
    };
  })();

  /* ---------------- persisted preferences (tiny, guarded) ------------ */
  var PREF_KEY = 'dd.prefs.v1';
  function loadPrefs() {
    try {
      var raw = localStorage.getItem(PREF_KEY);
      if (!raw) return { sound: true, best: 0 };
      var p = JSON.parse(raw);
      return { sound: p.sound !== false, best: Math.max(0, Number(p.best) || 0) };
    } catch (e) { return { sound: true, best: 0 }; }
  }
  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ sound: S.sound, best: S.best }));
    } catch (e) { /* a full quota must never break the game */ }
  }

  /* ---------------- state -------------------------------------------- */
  var prefs = loadPrefs();
  var S = {
    phase: 'boot',
    round: 0,
    dartsLeft: DARTS_PER_ROUND,
    influence: 0,
    roundScore: 0,
    bonus: 0,
    bonusEarned: [0, 0, 0],
    throwNo: 0,
    log: [],
    roundScores: [0, 0, 0],
    aim: { x: 0, y: 0 },
    power: 0,
    charging: false,
    chargeStart: 0,
    sound: prefs.sound,
    best: prefs.best,
    lastResult: null,
    calypsoLine: '',
    calypsoSpeaks: 0
  };

  var lounge = null, renderer = null;
  var flight = null;
  var viewTween = null;

  /* ---------------- boot --------------------------------------------- */
  function fail(reason, detail) {
    var stage = $('stage');
    if (stage) stage.classList.add('fallback');
    lounge = null;
    S.phase = 'title';
    var t = $('titleStart');
    if (t) { t.disabled = false; t.textContent = '▶  Play tournament'; }
    setOverlay('3D view unavailable', detail, 'Play tournament', false);
    setStatus(reason + '. The scorecard and keyboard controls still work.');
  }

  function boot() {
    var T = window.THREE;
    var stage = $('stage');
    if (!T) { fail('The local Three.js engine did not load', 'The scorecard, throw button and keyboard controls still work.'); return; }
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      fail('WebGL is unavailable in this browser', 'Enable hardware acceleration, or play with the throw button and keyboard.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    if (T.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
    }
    if (T.SRGBColorSpace !== undefined) renderer.outputColorSpace = T.SRGBColorSpace;

    var cv = renderer.domElement;
    cv.tabIndex = 0;
    cv.setAttribute('role', 'application');
    cv.setAttribute('aria-label',
      'Policy dartboard. Arrow keys aim, hold and release Space to throw, or use the Throw dart button.');
    stage.insertBefore(cv, stage.firstChild);

    try {
      lounge = L.build(T, renderer, { reducedMotion: reduceMotion });
      lounge.setView(1);
    } catch (e) {
      fail('The 3D boardroom could not be built', 'The scorecard, throw button and keyboard controls still work.');
      return;
    }

    doResize();
    if (window.ResizeObserver) new window.ResizeObserver(doResize).observe(stage);
    window.addEventListener('resize', doResize);

    S.phase = 'title';
    var start = $('titleStart');
    start.disabled = false;
    start.textContent = '▶  Play tournament';
    start.addEventListener('click', enterArena);
    requestAnimationFrame(frame);
  }

  function doResize() {
    if (!lounge || !renderer) return;
    var stage = $('stage');
    var w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    lounge.resize(w, h);
  }

  /* ---------------- frame loop --------------------------------------- */
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function wobble(t) {
    var r = ROUNDS[S.round] || ROUNDS[0];
    if (reduceMotion || !r.wobble || S.phase === 'title') return { x: 0, y: 0 };
    var w = r.wobble;
    return {
      x: Math.sin(t * 0.00092) * w + Math.sin(t * 0.00241) * w * 0.42,
      y: Math.cos(t * 0.00113) * w + Math.cos(t * 0.00287) * w * 0.38
    };
  }

  function effectiveAim(t) {
    var w = wobble(t);
    return { x: S.aim.x + w.x, y: S.aim.y + w.y };
  }

  function updateReticle(t) {
    var ret = $('reticle');
    if (!lounge || S.phase !== 'play') { ret.style.display = 'none'; return; }
    var a = effectiveAim(t);
    var p = lounge.project(a.x, a.y);
    ret.style.display = 'block';
    ret.style.left = p.x + 'px';
    ret.style.top = p.y + 'px';

    var res = M.evaluate(a.x, a.y);
    ret.classList.toggle('cold', !res.inBoard || res.value < 0);

    // wedge highlight + aim chip follow the reticle
    lounge.highlightWedge(res.wedge);
    var chip = $('aimChip');
    var label = res.inBoard
      ? res.name + (res.multiplier > 1 ? ' ×' + res.multiplier : '') + ' · ' + (res.value > 0 ? '+' : '') + res.value
      : 'Off the board · 0';
    chip.innerHTML = 'Aim: <b>' + label + '</b>';
    chip.className = 'chip ' + (!res.inBoard ? 'bad' : res.value > 0 ? 'ok' : 'bad');
  }

  function frame(t) {
    requestAnimationFrame(frame);
    if (!lounge) return;

    if (viewTween) {
      var v = Math.min(1, (t - viewTween.start) / viewTween.dur);
      lounge.setView(viewTween.from + (viewTween.to - viewTween.from) * easeInOut(v));
      if (v >= 1) viewTween = null;
    }

    if (flight) {
      var f = flight;
      var p = Math.min(1, (t - f.start) / f.dur);
      var e = 1 - Math.pow(1 - p, 2.2);
      f.dart.position.lerpVectors(f.from, f.to, e);
      f.dart.position.y += Math.sin(Math.PI * e) * f.arc;
      f.dart.rotation.z = (e - 0.5) * 0.05;
      if (p >= 1) land();
    }

    updateReticle(t);
    updatePowerUI(t);
    lounge.render(t);
  }

  function updatePowerUI(t) {
    var el = $('powerFill');
    var meter = $('powerMeter');
    if (!el) return;
    var val = S.charging ? powerAt(t) : 0;
    el.style.width = Math.round(val * 100) + '%';
    if (meter) meter.setAttribute('aria-valuenow', String(Math.round(val * 100)));
  }

  /* A triangle wave: up over 1.1s and back down, so timing matters. */
  function powerAt(t) {
    var f = ((t - S.chargeStart) / 1100) % 2;
    if (f < 0) f += 2;
    return f <= 1 ? f : 2 - f;
  }

  /* ---------------- overlay + status --------------------------------- */
  var overlayAction = null;
  function setOverlay(title, text, btnLabel, enabled, action) {
    $('overlayTitle').textContent = title;
    $('overlayText').textContent = text;
    var b = $('overlayBtn');
    b.textContent = btnLabel;
    b.disabled = !enabled;
    overlayAction = action || null;
    $('overlay').hidden = false;
  }
  function hideOverlay() { $('overlay').hidden = true; }

  function setStatus(text) {
    var el = $('status');
    if (el) el.textContent = text;
  }
  function setCommentary(text) {
    var el = $('commentary');
    if (el) el.textContent = text;
    /* Calypso talks whenever the panel changes: the bust nods and its meter
     * runs, so the advice is visibly hers and not a floating caption. */
    S.calypsoLine = text;
    S.calypsoSpeaks++;
    if (lounge) { try { lounge.calypsoSpeak(); } catch (e) {} }
  }
  function announce(text) {
    var el = $('status');
    if (el) el.textContent = text;
  }

  /* ---------------- scoring ------------------------------------------- */
  function pick(arr) { return arr[S.throwNo % arr.length]; }

  function computeHit(power, exact, t) {
    var r = ROUNDS[S.round] || ROUNDS[0];
    if (exact) return { x: S.aim.x, y: S.aim.y };
    var err = power - SWEET;
    var sev = Math.min(1, Math.abs(err) / r.powerTol);
    var scatter = Math.pow(sev, 1.85) * 0.46;
    if (scatter === 0) return { x: S.aim.x, y: S.aim.y };
    var a = effectiveAim(t);
    var dir = err < 0 ? -1 : 1;                 // under-powered falls short
    var lateral = Math.sin((S.throwNo + 1) * 2.399963);
    var drift = Math.cos((S.throwNo + 1) * 1.618034);
    return {
      x: a.x + scatter * lateral * 0.6,
      y: a.y + scatter * (dir * 0.82 + drift * 0.18)
    };
  }

  function floater(res, hit) {
    var wrap = $('floaters');
    if (!wrap) return;
    var el = document.createElement('div');
    el.className = 'floater ' + (res.value > 0 ? 'up' : res.value < 0 ? 'down' : 'flat');
    el.textContent = res.inBoard ? (res.value > 0 ? '+' : '') + res.value : 'MISS';
    var p = lounge ? lounge.project(hit.x, hit.y) : { x: 160, y: 160 };
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    wrap.appendChild(el);
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1400);
  }

  function commentaryFor(res) {
    if (!res.inBoard) return pick(COMM.miss);
    if (res.band === 'bull') return COMM.bull;
    if (res.band === 'outer bull') return COMM.outer;
    if (res.value > 0 && res.multiplier === 3) return pick(COMM.great);
    if (res.value > 0) return pick(COMM.good);
    return pick(COMM.bad);
  }

  function appendLog(res, round, dartNo) {
    var body = $('throwLog');
    var empty = $('logEmpty');
    if (empty && empty.parentNode) empty.parentNode.removeChild(empty);
    var tr = document.createElement('tr');
    tr.dataset.sign = res.value > 0 ? 'up' : res.value < 0 ? 'down' : 'flat';
    var cells = [
      String(round + 1),
      String(dartNo),
      res.name,
      res.band === 'single' ? 'single' : res.band,
      (res.value > 0 ? '+' : '') + res.value
    ];
    cells.forEach(function (c) {
      var td = document.createElement('td');
      td.textContent = c;
      tr.appendChild(td);
    });
    body.appendChild(tr);
    var scroll = body.closest('.tableScroll');
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }

  function resolveThrow(res, hit) {
    S.influence += res.value;
    S.roundScore += res.value;
    S.lastResult = res;

    var dartNo = DARTS_PER_ROUND - S.dartsLeft;
    appendLog(res, S.round, dartNo);
    floater(res, hit);
    setCommentary(commentaryFor(res));

    if (!res.inBoard) Audio.snort();
    else if (res.value < 0) { Audio.chordDown(); Audio.snort(); }
    else if (res.multiplier === 3 || res.band === 'bull') { Audio.chordUp(); Audio.whinny(); }
    else Audio.chordUp();

    var msg = res.inBoard
      ? (res.value > 0 ? '+' : '') + res.value + ' influence · ' + res.text
      : 'Off target · 0 influence';
    announce('Round ' + (S.round + 1) + ', dart ' + dartNo + ': ' + msg + '.');

    if (S.dartsLeft <= 0) endRound();
    else S.phase = 'play';
    renderScore();
  }

  /* ---------------- throwing ----------------------------------------- */
  function throwDart(power, opts) {
    opts = opts || {};
    if (S.phase !== 'play') return false;
    var t = performance.now();
    S.charging = false;
    S.phase = 'flight';
    S.dartsLeft--;
    S.throwNo++;

    var hit = computeHit(power, opts.exact, t);
    var res = M.evaluate(hit.x, hit.y);

    Audio.whoosh();
    renderScore();

    if (!lounge) { landing(res, hit); return true; }

    var T = lounge.THREE;
    var from = lounge.camera.position.clone();
    from.x += 0.20; from.y -= 0.38; from.z -= 0.09;
    var to = new T.Vector3(hit.x, M.CENTER_Y + hit.y, lounge.dartTipZ);
    if (!res.inBoard) to.z = 0.024;             // a miss sticks in the panelling

    var dart = lounge.spawnDart(hit.x, hit.y);
    dart.position.copy(from);
    flight = {
      dart: dart, from: from, to: to, res: res, hit: hit,
      start: t, dur: reduceMotion ? 90 : 430,
      arc: reduceMotion ? 0 : 0.08
    };
    return true;
  }

  function land() {
    var f = flight;
    flight = null;
    if (!f) return;
    f.dart.position.copy(f.to);
    f.dart.rotation.z = 0;
    landing(f.res, f.hit);
  }

  function landing(res, hit) {
    Audio.thunk(res.inBoard);
    if (res.inBoard && res.multiplier > 1) Audio.tink();
    resolveThrow(res, hit);
    if (lounge && S.phase === 'play') lounge.highlightWedge(M.evaluate(S.aim.x, S.aim.y).wedge);
  }

  /* ---------------- scoreboard --------------------------------------- */
  function renderScore() {
    var r = ROUNDS[S.round] || ROUNDS[0];
    if ($('scoreInfluence')) $('scoreInfluence').textContent = String(S.influence);
    if ($('scoreDarts')) $('scoreDarts').textContent = String(S.dartsLeft);
    if ($('scoreRound')) $('scoreRound').textContent = (S.round + 1) + ' / 3';
    if ($('scoreGoal')) $('scoreGoal').textContent = String(r.goal);

    if ($('roundChip')) {
      $('roundChip').innerHTML = 'Round <b>' + (S.round + 1) + '</b> · ' + S.dartsLeft + ' dart' +
        (S.dartsLeft === 1 ? '' : 's');
    }
    if ($('runChip')) $('runChip').innerHTML = 'Influence <b>' + S.influence + '</b>';

    var tol = r.powerTol;
    if ($('powerSweet')) {
      $('powerSweet').style.left = Math.round((SWEET - tol) * 100) + '%';
      $('powerSweet').style.width = Math.round(tol * 200) + '%';
    }

    var canThrow = S.phase === 'play' && !S.charging;
    if ($('btnThrow')) $('btnThrow').disabled = !canThrow;
    if ($('btnNext')) $('btnNext').disabled = S.phase !== 'between';

    var list = $('roundList');
    if (list) {
      // while the between-rounds card is up, the finished round reads as done
      // and the upcoming one already reads as active
      var gate = S.phase === 'between' || S.phase === 'done';
      var shownActive = S.phase === 'between' ? S.round + 1 : S.round;
      for (var i = 0; i < list.children.length; i++) {
        var li = list.children[i];
        var rr = ROUNDS[i];
        var done = i < S.round || (i === S.round && gate);
        li.classList.toggle('active', i === shownActive && S.phase !== 'done');
        li.classList.toggle('done', done);
        var got = S.roundScores[i] || 0;
        var bonus = S.bonusEarned[i] || 0;
        li.lastChild.textContent = got + ' / ' + rr.goal + (bonus ? ' ★' : '');
      }
    }
  }

  /* ---------------- round + tournament flow --------------------------- */
  function takeTheBoard() {
    if (S.phase !== 'intro') return;
    hideOverlay();
    S.phase = 'play';
    Audio.resume();
    Audio.setEnabled(S.sound);
    Audio.hoof();
    if (lounge) {
      viewTween = { from: 0, to: 1, start: performance.now(), dur: reduceMotion ? 1 : 1000 };
    }
    var cv = renderer && renderer.domElement;
    if (cv) { try { cv.focus({ preventScroll: true }); } catch (e) { try { cv.focus(); } catch (e2) {} } }
    renderScore();
  }

  function beginRound(i) {
    S.round = i;
    S.dartsLeft = DARTS_PER_ROUND;
    S.roundScore = 0;
    S.aim = { x: 0, y: 0 };
    S.charging = false;
    S.phase = 'intro';
    flight = null;
    viewTween = null;
    if (lounge) { lounge.clearDarts(); lounge.setView(0); }
    var r = ROUNDS[i];
    setCommentary(COMM.intro[i]);
    setOverlay(
      'Round ' + (i + 1) + ' of 3 · ' + r.name,
      r.brief + ' Objective: ' + r.goal + ' influence from five darts.',
      'Take the board', true, takeTheBoard
    );
    setStatus('Round ' + (i + 1) + ': ' + r.name + ' — reach ' + r.goal + ' influence.');
    renderScore();
  }

  function startTournament() {
    S.influence = 0;
    S.bonus = 0;
    S.throwNo = 0;
    S.lastResult = null;
    S.roundScores = [0, 0, 0];
    S.bonusEarned = [0, 0, 0];
    var body = $('throwLog');
    if (body) body.innerHTML = '<tr id="logEmpty"><td colspan="5">No darts thrown yet.</td></tr>';
    var wrap = document.querySelector('.tableScroll');
    if (wrap) wrap.scrollTop = 0;
    setCommentary(COMM.open);
    beginRound(0);
  }

  function endRound() {
    var r = ROUNDS[S.round];
    S.roundScores[S.round] = S.roundScore;
    var met = S.roundScore >= r.goal;
    var bonus = met ? GOAL_BONUS : 0;
    S.influence += bonus;
    S.bonus += bonus;
    S.bonusEarned[S.round] = bonus;
    setCommentary(met ? COMM.roundWin[S.round] : COMM.roundLoss[S.round]);

    if (S.round >= ROUNDS.length - 1) { finish(); return; }

    S.phase = 'between';
    flight = null;
    setOverlay(
      'Round ' + (S.round + 1) + ' complete',
      r.name + ': ' + S.roundScore + ' of ' + r.goal + ' influence. ' +
        (met ? 'Objective met — +25 banked.' : 'Objective missed — no bonus.') +
        ' Running total ' + S.influence + '.',
      'Next round: ' + ROUNDS[S.round + 1].name, true,
      function () { if (S.phase === 'between') beginRound(S.round + 1); }
    );
    setStatus((met ? 'Objective met, +25 bonus. ' : 'Objective missed. ') +
      'Running total ' + S.influence + ' influence.');
    renderScore();
  }

  function finish() {
    S.phase = 'done';
    var total = S.influence;
    var verdict, line;
    if (total >= 600) { verdict = 'Accelerationist of the Year'; line = COMM.final.ace; }
    else if (total >= 420) { verdict = 'The frontier is open'; line = COMM.final.open; }
    else if (total >= 260) { verdict = 'The committee wants another meeting'; line = COMM.final.meeting; }
    else { verdict = 'Motion to delay, indefinitely'; line = COMM.final.delay; }

    var newBest = total > S.best;
    if (newBest) { S.best = total; savePrefs(); }

    setCommentary(line);
    Audio.fanfare();
    Audio.whinny();
    if (lounge) viewTween = { from: 1, to: 0, start: performance.now(), dur: reduceMotion ? 1 : 1200 };

    setOverlay(
      verdict,
      'Final influence ' + total + ' · goal bonuses ' + S.bonus + ' · best in this browser ' + S.best +
        (newBest ? ' (new best)' : '') + '.',
      'Play again', true, restart
    );
    setStatus('Tournament complete. Final influence ' + total + ', bonuses ' + S.bonus + '. ' + verdict + '.');
    renderScore();
  }

  function restart() {
    Audio.ui();
    if (S.phase === 'title') { enterArena(); return; }
    startTournament();
  }

  function enterArena() {
    Audio.resume();
    Audio.setEnabled(S.sound);
    $('titleScreen').hidden = true;
    $('arena').hidden = false;
    doResize();
    startTournament();
  }

  function backToTitle() {
    S.phase = 'title';
    flight = null;
    viewTween = null;
    if (lounge) { lounge.clearDarts(); lounge.setView(0); }
    $('arena').hidden = true;
    $('titleScreen').hidden = false;
    hideOverlay();
    var t = $('titleStart');
    if (t) t.focus();
  }

  /* ---------------- input -------------------------------------------- */
  function clampAim() {
    var lim = M.R * 1.16;
    var len = Math.sqrt(S.aim.x * S.aim.x + S.aim.y * S.aim.y);
    if (len > lim && len > 0) {
      S.aim.x = S.aim.x / len * lim;
      S.aim.y = S.aim.y / len * lim;
    }
  }

  function aimFromEvent(e) {
    if (!lounge) return;
    var a = lounge.aimFromClient(e.clientX, e.clientY);
    if (a) S.aim = a;
  }

  function onKeyDown(e) {
    if (S.phase === 'play') {
      var step = e.shiftKey ? 0.006 : 0.02;
      if (e.key === 'ArrowLeft') { S.aim.x -= step; e.preventDefault(); clampAim(); return; }
      if (e.key === 'ArrowRight') { S.aim.x += step; e.preventDefault(); clampAim(); return; }
      if (e.key === 'ArrowUp') { S.aim.y += step; e.preventDefault(); clampAim(); return; }
      if (e.key === 'ArrowDown') { S.aim.y -= step; e.preventDefault(); clampAim(); return; }
      if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        if (!e.repeat && !S.charging) {
          S.charging = true;
          S.chargeStart = performance.now();
          Audio.resume();
          renderScore();
        }
        return;
      }
      if (e.key === 't' || e.key === 'T') { e.preventDefault(); throwDart(SWEET); return; }
    }
    if ((e.key === 'n' || e.key === 'N') && S.phase === 'between') {
      e.preventDefault();
      beginRound(S.round + 1);
    }
  }

  function onKeyUp(e) {
    if ((e.key === ' ' || e.key === 'Spacebar') && S.charging) {
      e.preventDefault();
      throwDart(powerAt(performance.now()));
    }
  }

  function wireInput() {
    var cv = renderer && renderer.domElement;
    if (cv) {
      cv.addEventListener('pointermove', function (e) {
        if (S.phase !== 'play') return;
        aimFromEvent(e);
      });
      cv.addEventListener('pointerdown', function (e) {
        if (S.phase !== 'play' || (e.button !== undefined && e.button !== 0)) return;
        e.preventDefault();
        aimFromEvent(e);
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        S.charging = true;
        S.chargeStart = performance.now();
        Audio.resume();
        renderScore();
      });
      cv.addEventListener('pointerup', function (e) {
        if (!S.charging) return;
        aimFromEvent(e);
        throwDart(powerAt(performance.now()));
      });
      cv.addEventListener('pointercancel', function () {
        if (S.charging) { S.charging = false; renderScore(); }
      });
      cv.addEventListener('blur', function () {
        if (S.charging) { S.charging = false; renderScore(); }
      });
      cv.addEventListener('keydown', onKeyDown);
      cv.addEventListener('keyup', onKeyUp);
    }
    document.addEventListener('keydown', function (e) {
      if ((e.key === 'n' || e.key === 'N') && S.phase === 'between') {
        e.preventDefault();
        beginRound(S.round + 1);
      }
    });
  }

  /* ---------------- chrome ------------------------------------------- */
  function buildLegend() {
    var box = $('legend');
    if (!box) return;
    box.innerHTML = '';
    WEDGES.forEach(function (w) {
      var row = document.createElement('div');
      row.className = 'legendRow';
      var span = document.createElement('span');
      var sw = document.createElement('i');
      sw.className = 'swatch';
      sw.style.background = w.sign > 0 ? '#123a44' : '#4a1119';
      sw.style.borderColor = w.sign > 0 ? '#63e2ff' : '#ff3546';
      span.appendChild(sw);
      span.appendChild(document.createTextNode(w.name));
      var b = document.createElement('b');
      b.textContent = (w.sign > 0 ? '+' : '') + w.value;
      row.appendChild(span);
      row.appendChild(b);
      box.appendChild(row);
    });
  }

  function updateSoundButton() {
    var b = $('btnSound');
    if (!b) return;
    var label = S.sound ? 'Sound on' : 'Sound off';
    var span = $('soundLabel');
    if (span) span.textContent = ' ' + label;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', String(S.sound));
  }

  function toggleSound() {
    S.sound = !S.sound;
    Audio.setEnabled(S.sound);
    if (S.sound) Audio.ui();
    savePrefs();
    updateSoundButton();
  }

  function openNotes(force) {
    var d = $('notes');
    var b = $('btnHelp');
    if (!d) return;
    var open = force === undefined ? !d.open : !!force;
    d.open = open;
    if (b) b.setAttribute('aria-expanded', String(open));
    if (open) d.scrollIntoView({ block: 'nearest' });
  }

  function wireChrome() {
    var b;
    if ((b = $('btnHelp'))) b.addEventListener('click', function () { openNotes(); });
    if ((b = $('titleHelp'))) b.addEventListener('click', function () { openNotes(true); });
    if ((b = $('btnSound'))) b.addEventListener('click', toggleSound);
    if ((b = $('overlayBtn'))) b.addEventListener('click', function () {
      if (typeof overlayAction === 'function') overlayAction();
    });
    if ((b = $('btnThrow'))) b.addEventListener('click', function () {
      Audio.resume();
      throwDart(SWEET);
    });
    if ((b = $('btnNext'))) b.addEventListener('click', function () {
      if (S.phase === 'between') beginRound(S.round + 1);
    });
    if ((b = $('btnRestart'))) b.addEventListener('click', restart);
    if ((b = $('btnTitle'))) b.addEventListener('click', backToTitle);
    var notes = $('notes');
    if (notes) notes.addEventListener('toggle', function () {
      var hb = $('btnHelp');
      if (hb) hb.setAttribute('aria-expanded', String(notes.open));
    });
  }

  /* ---------------- test / inspection hook ---------------------------- */
  function bandRadiusFrac(band) {
    switch (band) {
      case 'bull': return M.BAND.BULL * 0.5;
      case 'outer bull': return (M.BAND.BULL + M.BAND.OUTER_BULL) / 2;
      case 'single': return (M.BAND.OUTER_BULL + M.BAND.TREBLE_IN) / 2;
      case 'treble': return (M.BAND.TREBLE_IN + M.BAND.TREBLE_OUT) / 2;
      case 'double': return (M.BAND.DOUBLE_IN + M.BAND.DOUBLE_OUT) / 2;
      default: return 0;
    }
  }

  function throwAtPoint(x, y) {
    if (S.phase !== 'play') return null;
    S.dartsLeft--;
    S.throwNo++;
    S.phase = 'flight';
    var res = M.evaluate(x, y);
    /* Stick a real dart in the board. Without this the button and the
     * deterministic harness scored throws that left no visible trace. */
    if (lounge) lounge.spawnDart(x, y);
    landing(res, { x: x, y: y });
    return res;
  }

  function snapshot() {
    var body = $('throwLog');
    return {
      phase: S.phase,
      round: S.round,
      roundName: (ROUNDS[S.round] || ROUNDS[0]).name,
      roundGoal: (ROUNDS[S.round] || ROUNDS[0]).goal,
      dartsLeft: S.dartsLeft,
      influence: S.influence,
      roundScore: S.roundScore,
      bonus: S.bonus,
      throwNo: S.throwNo,
      logCount: body ? body.querySelectorAll('tr').length - (body.querySelector('#logEmpty') ? 1 : 0) : 0,
      best: S.best,
      sound: S.sound,
      hasWebGL: !!lounge,
      dartsOnBoard: lounge ? lounge.dartCount() : 0,
      aim: { x: S.aim.x, y: S.aim.y },
      lastResult: S.lastResult,
      calypsoLine: S.calypsoLine,
      calypsoSpeaks: S.calypsoSpeaks
    };
  }

  function attachTestHook() {
    window.__DELAY_DARIO_TEST__ = {
      model: M,
      rounds: ROUNDS.map(function (r) { return { name: r.name, goal: r.goal, powerTol: r.powerTol }; }),
      bandRadiusFrac: bandRadiusFrac,
      evaluate: M.evaluate,
      pointFor: M.pointFor,
      wedgeCount: WEDGES.length,
      snapshot: snapshot,
      setAim: function (x, y) { S.aim = { x: x, y: y }; },
      aimWedge: function (i, r) {
        var p = M.pointFor(i, r === undefined ? bandRadiusFrac('single') : r);
        S.aim = { x: p.x, y: p.y };
        return S.aim;
      },
      throwAt: throwAtPoint,
      throwPerfect: function () { return throwDart(SWEET); },
      throwPower: function (p) { return throwDart(p, { exact: true }); },
      start: enterArena,
      takeBoard: takeTheBoard,
      nextRound: function () { if (S.phase === 'between') beginRound(S.round + 1); },
      restart: restart,
      backToTitle: backToTitle,
      setSound: function (v) { if (S.sound !== !!v) toggleSound(); return S.sound; },
      audioRunning: function () { return Audio.isOn(); },
      /* Sound is asserted through this log rather than by listening: a muted
       * sound must leave the log empty. */
      audio: {
        events: function () { return Audio.events(); },
        clear: function () { Audio.clearEvents(); },
        on: function () { return Audio.isOn(); },
        context: function () { return Audio.contextState(); }
      },
      calypso: {
        present: function () { return !!(lounge && lounge.calypso); },
        line: function () { return S.calypsoLine; },
        speaks: function () { return S.calypsoSpeaks; },
        bounds: function () { return lounge ? lounge.calypsoBounds() : null; },
        screenRect: function () { return lounge ? lounge.calypsoScreenRect() : null; },
        boardCircle: function () { return lounge ? lounge.boardScreenCircle() : null; }
      },
      openNotes: openNotes
    };
  }

  /* ---------------- init --------------------------------------------- */
  function start() {
    buildLegend();
    updateSoundButton();
    wireChrome();
    if (!S.sound) Audio.setEnabled(false);
    setStatus('Ready. Pick a zone and take the target.');
    boot();
    wireInput();
    attachTestHook();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
