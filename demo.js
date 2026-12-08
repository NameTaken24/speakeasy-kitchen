'use strict';
/*
 * SpeakEasy Kitchen: auto-playing demo for the presentation video.
 *
 * Open index.html?autoplay and press "Play demo". The real prototype runs a scripted cooking
 * session on its own: Sheila's lines are spoken and fed into the same handler the microphone
 * uses, so every hub reply, timer, shutoff and text message is produced by app.js.
 *
 * index.html?autoplay&record also records the tab to an MP4 (used by video/record.js).
 * Voice clips come from video/tts/*.wav (Windows "Zira" voice). If a clip is missing the
 * browser's own voice is used instead, so the page still works live.
 */
(function () {
  const params = new URLSearchParams(location.search);
  if (!params.has('autoplay') || document.body.dataset.page !== 'dashboard') return;
  const RECORD = params.has('record');

  /* ---------------- Page chrome ---------------- */

  document.body.classList.add('video-mode');
  const ui = document.createElement('div');
  ui.innerHTML = `
    <div id="demoCard" class="demo-card show">
      <div class="demo-card-inner">
        <div class="demo-card-kicker">MIS 3400 · Team Peter Millar</div>
        <div class="demo-card-title">SpeakEasy Kitchen</div>
        <div class="demo-card-sub">Prototype demo: one cooking session with Sheila, and peace of mind for David</div>
        <button id="demoStart" class="big-btn" type="button">Play demo</button>
      </div>
    </div>
    <div id="demoCaption" class="demo-caption">
      <div id="demoScene" class="demo-scene"></div>
      <div class="demo-line"><span id="demoWho" class="demo-who"></span><span id="demoText" class="demo-text"></span></div>
    </div>
    <div id="demoTap" class="demo-tap"></div>`;
  document.body.append(...ui.children);

  const $id = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, timeout = 60000) {
    const t0 = Date.now();
    while (!fn()) { if (Date.now() - t0 > timeout) return false; await wait(100); }
    return true;
  }

  function caption(who, text) {
    const w = $id('demoWho');
    w.className = 'demo-who ' + who;
    w.textContent = { sheila: 'Sheila', hub: 'SpeakEasy hub', note: '' }[who] || '';
    w.hidden = who === 'note';
    const t = $id('demoText');
    t.className = 'demo-text ' + who;
    t.textContent = who === 'sheila' ? `“${text}”` : text;
  }
  /** Time to comfortably read a card or caption: about 4 words a second, never under 3.5 s. */
  const readMs = (text) => Math.max(3500, 1200 + text.trim().split(/\s+/).length * 250);
  function sceneLabel(text) { $id('demoScene').textContent = text; }

  async function card(kicker, title, sub, ms = 3200) {
    const c = $id('demoCard');
    c.querySelector('.demo-card-kicker').textContent = kicker;
    c.querySelector('.demo-card-title').textContent = title;
    c.querySelector('.demo-card-sub').textContent = sub;
    c.classList.add('show');
    await wait(Math.max(ms, readMs(kicker + ' ' + title + ' ' + sub)));
    c.classList.remove('show');
    await wait(500);
  }

  async function tap(el) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const d = $id('demoTap');
    d.style.left = r.left + r.width / 2 + 'px';
    d.style.top = r.top + r.height / 2 + 'px';
    d.classList.remove('go'); void d.offsetWidth; d.classList.add('go');
    el.classList.add('demo-pressed');
    await wait(450);
    el.classList.remove('demo-pressed');
  }

  function focusPhone(on) { document.querySelector('.phone').classList.toggle('demo-focus', on); }

  /* ---------------- Audio: every sound goes through one mixer we can record ---------------- */

  let ctx = null, master = null, recDest = null;
  function ensureAudio() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.connect(ctx.destination);
    recDest = ctx.createMediaStreamDestination();
    master.connect(recDest);
    // An inaudible signal keeps the recorded audio track continuous. Without it the recorder
    // skips silent stretches and the voices drift out of sync with the picture.
    const keep = ctx.createOscillator(), kg = ctx.createGain();
    keep.frequency.value = 30; kg.gain.value = 0.0006;
    keep.connect(kg).connect(recDest);
    keep.start();
    audioCtx = ctx; // app.js checks this before playing chimes
  }

  // Replace app.js's tone() so chimes and alerts go through the recordable mixer.
  window.tone = function (freqs, dur = 0.18, gap = 0.06, vol = 0.18) {
    if (!ctx) return;
    let t = ctx.currentTime;
    for (const f of freqs) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(master);
      o.start(t); o.stop(t + dur + 0.02);
      t += dur + gap;
    }
  };

  async function sha1(s) {
    const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  }
  const clips = new Map();
  function loadClip(voice, text) {
    const key = voice + '|' + text;
    if (!clips.has(key)) {
      clips.set(key, (async () => {
        const h = await sha1(key);
        const r = await fetch(`video/tts/${h}.wav?v=${encodeURIComponent(voice)}&t=${encodeURIComponent(text)}`);
        if (!r.ok) throw new Error('no clip');
        return ctx.decodeAudioData(await r.arrayBuffer());
      })().catch(() => null));
    }
    return clips.get(key);
  }

  function browserSpeak(text, voice) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return setTimeout(resolve, 600 + text.length * 45);
      const u = new SpeechSynthesisUtterance(text);
      u.rate = voice === 'sheila' ? 0.8 : 0.85;
      u.pitch = voice === 'sheila' ? 0.8 : 1;
      const v = pickVoice(); if (v) u.voice = v;
      u.onend = u.onerror = () => setTimeout(resolve, 250);
      setTimeout(resolve, 4000 + text.length * 120);
      speechSynthesis.speak(u);
    });
  }

  function playClip(buf, text, voice) {
    if (!buf) return browserSpeak(text, voice);
    return new Promise((resolve) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.connect(master);
      s.onended = () => setTimeout(resolve, 280);
      s.start();
    });
  }

  // One queue for every voice line, so Sheila and the hub never talk over each other.
  const t0 = Date.now();
  let queue = Promise.resolve();
  let pending = 0;
  let lastActivity = Date.now();
  function enqueue(voice, text, onStart) {
    pending++;
    const clip = loadClip(voice, text); // start fetching right away
    const p = queue.then(async () => {
      const buf = await clip;
      console.log(`[demo] ${((Date.now() - t0) / 1000).toFixed(1)}s ${voice}${buf ? '' : ' (NO CLIP, browser voice)'}: ${text}`);
      if (voice === 'hub') { speaking = true; updatePill(); }
      onStart();
      await playClip(buf, text, voice);
    }).finally(() => {
      pending--;
      lastActivity = Date.now();
      if (!pending) { speaking = false; updatePill(); }
    });
    queue = p.catch(() => {});
    return p;
  }

  // Replace app.js's say(): same behavior, but the line is shown when it is actually spoken.
  window.say = function (text) {
    state.lastSaid = text;
    return enqueue('hub', text, () => { log('hub', text); uiEvent('hub', text); caption('hub', text); });
  };

  // The mic pill shows what a live session would: listening, speaking, or Sheila away.
  window.updatePill = function () {
    const p = document.getElementById('micPill');
    if (!p) return;
    if (state.away) { p.className = 'pill away'; p.textContent = 'Sheila is away'; }
    else if (speaking) { p.className = 'pill speaking'; p.textContent = 'Speaking'; }
    else { p.className = 'pill listening'; p.textContent = 'Listening'; }
  };

  /** Wait until nothing has been said for a moment. */
  async function idle(gap = 900) {
    for (;;) {
      await wait(120);
      if (!pending && Date.now() - lastActivity >= gap) return;
    }
  }

  /** Sheila speaks; her words go into the same handler the microphone feeds. */
  async function sheila(text) {
    await idle(500);
    await enqueue('sheila', text, () => { caption('sheila', text); showHeard(text, true); });
    heard(text, 'voice');
    await wait(150);
    await idle();
  }

  /** Sheila taps the touchscreen. */
  async function touch(el, fn) {
    await idle(500);
    await tap(el);
    fn();
    await wait(150);
    await idle();
  }

  async function note(text, ms = 2600) {
    await idle(400);
    caption('note', text);
    await wait(Math.max(ms, readMs(text)));
  }

  function quietReset() {
    resetAppliances();
    state.timers = [];
    state.recipe = null;
    state.pending = null;
    state.away = false;
    render();
    uiEvent('hub', 'All appliances are currently off.');
    showHeard('—', false);
  }
  function quietSettings(patch) {
    Object.assign(state.settings, patch);
    const form = document.getElementById('settingsForm');
    for (const [k, v] of Object.entries(patch)) if (form.elements[k]) form.elements[k].value = String(v);
  }

  /* ---------------- The script ---------------- */

  async function runScript() {
    // Tight cut (under 3 minutes) so the video supports the talk instead of replacing it.
    const CARD = 1900;
    quietSettings({ limitMin: 90, graceMin: 3 }); // keeps the safety check out of the way until scene 5
    state.speed = 60;
    await wait(3000); // opening: the full app screen, so the presenter can introduce it

    // 1. Voice control (+ touch)
    sceneLabel('Story 1 · Voice control');
    await card('Story 1', 'Voice control', 'Sheila talks naturally. The hub confirms before any heat and says what it did.', CARD);
    await sheila('Um, turn on the, the oven to three fifty.');
    await sheila('Yes.');

    // 3. Reassurance
    sceneLabel('Story 3 · Reassurance check');
    await sheila('Is everything off?');
    caption('note', 'Touch works too: Sheila taps Yes on the screen.');
    await touch(document.querySelector('#touchPanel [data-say="Yes"]'), () => actions.heard('Yes', 'touch'));

    // 5 + 6. Forgotten appliance, auto shutoff, caregiver text
    quietReset();
    quietSettings({ limitMin: 30, graceMin: 3 });
    sceneLabel('Stories 5 + 6 · Forgotten appliance');
    await card('Stories 5 + 6', 'Warning, shutoff, and one text', 'No answer after 30 minutes: the power is cut and David gets one text.', 2400);
    // Skillet already on and hot (Story 1 already showed the confirm-before-heat step).
    turnOn('skillet', 'medium');
    state.app.skillet.reached = true;
    state.app.skillet.temp = targetTemp(state.app.skillet);
    render();
    uiEvent('hub', 'The skillet is now on at medium heat.');
    await note('Sheila is cooking with the skillet on. The doorbell rings and she forgets it.', 1800);
    state.away = true; updatePill(); render();
    state.speed = 1800;
    caption('note', 'Demo time: 30 minutes pass in a second.');
    await until(() => state.app.skillet.warning, 30000);
    state.speed = 60; // the 3-minute answer window plays out in about 3 seconds
    await idle(300);
    // app.js gives a live presenter at least 10 s to answer; the video only needs about 4.
    if (state.app.skillet.warning && state.app.skillet.warning.realEnd) state.app.skillet.warning.realEnd -= 6000;
    caption('note', 'No answer. The hub waits, then cuts the power.');
    const before = state.messages.length;
    await until(() => state.messages.length > before, 40000);
    state.speed = 60;
    focusPhone(true);
    await idle(600);
    await note('David gets one text: what happened, and that the kitchen is safe.', 3000);
    focusPhone(false);
    state.away = false; updatePill(); render();

    // 7 + 8. Caregiver side, summarized on one card (presenter covers details live)
    sceneLabel("Stories 7 + 8 · Caregiver phone");
    caption("note", "");
    await card("Stories 7 + 8", "Caregiver settings and weekly summary", "David sets the safety time from his phone and gets one \"all safe\" text each Sunday.", 3000);

    // End
    sceneLabel('');
    caption('note', '');
    await card('SpeakEasy Kitchen', 'Cook with confidence', 'Safety first · Dignity preserved · Buildable in three sprints', 3000);
    $id('demoCard').classList.add('show');
    await wait(500);
  }

  /* ---------------- Recording ---------------- */

  async function startRecording() {
    const display = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 30, cursor: 'never' },
      audio: false,
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
    });
    // Crop the capture to exactly the page area (the raw tab capture can include extra window area).
    const [videoTrack] = display.getVideoTracks();
    if (window.CropTarget && videoTrack.cropTo) {
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;z-index:-1;pointer-events:none;';
      document.body.appendChild(box);
      await videoTrack.cropTo(await CropTarget.fromElement(box));
      console.log('[demo] capture cropped to the page');
    }
    const stream = new MediaStream([videoTrack, ...recDest.stream.getAudioTracks()]);
    const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8000000, audioBitsPerSecond: 192000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.start(1000);
    console.log('[demo] recording as ' + mimeType);
    return async () => {
      await new Promise((r) => { rec.onstop = r; rec.stop(); });
      display.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'SpeakEasy_Kitchen_Demo.' + (mimeType.startsWith('video/mp4') ? 'mp4' : 'webm');
      document.body.appendChild(a);
      a.click();
    };
  }

  function setup() {
    const ov = document.getElementById('startOverlay');
    if (ov) ov.classList.add('hidden');
    uiEvent('hub', 'All appliances are currently off.');
    $id('demoStart').addEventListener('click', async (e) => {
      e.currentTarget.remove();
      $id('demoCard').classList.remove('show'); // first frame = the full, undimmed app
      await wait(600);
      ensureAudio();
      let stop = null;
      if (RECORD) {
        try { stop = await startRecording(); } catch (err) { console.error('[demo] recording failed: ' + err); }
        await wait(800);
      }
      if (params.has('test')) { // quick framing check: a few seconds with the caption bar filled
        $id('demoCard').classList.remove('show');
        sceneLabel('Framing test');
        caption('note', 'If you can read this whole line, the caption bar is fully in frame.');
        await wait(5000);
      } else {
        try { await runScript(); } catch (err) { console.error('[demo] script error: ' + (err && err.stack || err)); }
      }
      if (stop) await stop();
      window.__demoDone = true;
      console.log('[demo] done');
    });
    updatePill();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();
