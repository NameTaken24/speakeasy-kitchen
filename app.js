'use strict';
/*
 * SpeakEasy Kitchen: class prototype
 * Virtual appliances, voice control (Web Speech API), spoken timers, recipe guidance,
 * a forgotten-appliance safety monitor with auto-shutoff, and simulated caregiver texts.
 */

const USER = 'Sheila';
const CAREGIVER = 'David';
const ROOM_TEMP = 72;
const MIN_REAL_GRACE_MS = 10000; // always give the presenter at least 10 real seconds to answer a safety check
const TIMER_REPEAT_MS = 15000;   // a finished timer repeats its alarm this often until acknowledged
const PENDING_TTL_MS = 45000;    // a yes/no question expires after this long

const LEVELS = { 'low': 250, 'medium': 325, 'medium-high': 375, 'high': 425 };

const ICONS = {
  oven: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"><rect x="5" y="12" width="54" height="40" rx="6"/><rect x="11" y="19" width="32" height="26" rx="3" stroke-width="3"/><line x1="15" y1="38" x2="39" y2="38" stroke-width="3"/><circle cx="51" cy="24" r="2.5" fill="currentColor"/><circle cx="51" cy="34" r="2.5" fill="currentColor"/><line x1="12" y1="52" x2="12" y2="57"/><line x1="52" y1="52" x2="52" y2="57"/></svg>',
  kettle: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M16 52 L20 20 H44 L48 52 Z"/><path d="M44 26 C56 26 56 44 47 44"/><path d="M20 26 L9 18"/><line x1="26" y1="14" x2="38" y2="14"/><line x1="12" y1="56" x2="52" y2="56"/></svg>',
  skillet: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><ellipse cx="26" cy="34" rx="20" ry="12"/><ellipse cx="26" cy="34" rx="13" ry="7" stroke-width="2.5"/><line x1="45" y1="30" x2="60" y2="24" stroke-width="6"/><path d="M18 14 q3 -4 0 -8 M26 14 q3 -4 0 -8 M34 14 q3 -4 0 -8" stroke-width="2.5"/></svg>',
};

const APPLIANCE_BASE = {
  oven:    { id: 'oven',    name: 'Toaster Oven',     short: 'oven',    tau: 2.5 },
  kettle:  { id: 'kettle',  name: 'Electric Kettle',  short: 'kettle',  tau: 1.2 },
  skillet: { id: 'skillet', name: 'Electric Skillet', short: 'skillet', tau: 1.5 },
};

const RECIPES = {
  cookies: {
    name: 'chocolate chip cookies',
    done: 'Enjoy your cookies. The grandkids are lucky!',
    steps: [
      { text: "Let's preheat the toaster oven to 350 degrees.", heat: { id: 'oven', value: 350 } },
      { text: 'In a big bowl, cream together one stick of soft butter, half a cup of white sugar, and half a cup of brown sugar.' },
      { text: 'Stir in one egg and one teaspoon of vanilla.' },
      { text: 'Add one and a quarter cups of flour, half a teaspoon of baking soda, and a pinch of salt. Mix until just combined.' },
      { text: 'Fold in one cup of chocolate chips.' },
      { text: 'Scoop spoonfuls of dough onto the baking tray, about two inches apart, and put the tray in the oven.' },
      { text: 'The cookies bake for 12 minutes.', timer: { name: 'cookie', min: 12 } },
      { text: 'Put on your oven mitts and take the cookies out.', off: 'oven' },
      { text: 'Let the cookies cool on the tray for 5 minutes.' },
    ],
  },
  porkchops: {
    name: 'pan-seared pork chops',
    done: 'Enjoy your pork chops.',
    steps: [
      { text: 'Pat two pork chops dry and season both sides with salt, pepper, and a little garlic powder.' },
      { text: "Add a tablespoon of oil to the skillet. Let's heat it to medium-high.", heat: { id: 'skillet', value: 'medium-high' } },
      { text: 'Place the pork chops in the skillet. They cook for 5 minutes on the first side.', timer: { name: 'pork chop', min: 5 } },
      { text: 'Flip the pork chops over and cook the other side for 5 more minutes.', timer: { name: 'pork chop', min: 5 } },
      { text: 'The pork chops are done. Move them to a plate.', off: 'skillet' },
      { text: 'Let them rest for 5 minutes before serving.' },
    ],
  },
  chicken: {
    name: 'baked chicken breasts',
    done: 'Enjoy your dinner.',
    steps: [
      { text: "Let's preheat the toaster oven to 400 degrees.", heat: { id: 'oven', value: 400 } },
      { text: 'Place two chicken breasts in a small baking dish. Brush them with olive oil and season with salt, pepper, and paprika.' },
      { text: 'Put the dish in the oven. The chicken bakes for 22 minutes.', timer: { name: 'chicken', min: 22 } },
      { text: 'Put on your oven mitts and take the chicken out.', off: 'oven' },
      { text: "Let the chicken rest for 5 minutes, then it's ready to eat." },
    ],
  },
  casserole: {
    name: 'chicken and rice casserole',
    done: 'Enjoy your casserole.',
    steps: [
      { text: "Let's preheat the toaster oven to 375 degrees.", heat: { id: 'oven', value: 375 } },
      { text: 'In a bowl, mix two cups of cooked chicken, one can of cream of chicken soup, and two cups of cooked rice.' },
      { text: 'Spread the mixture into your baking dish and sprinkle a cup of shredded cheese on top.' },
      { text: 'Put the dish in the oven. The casserole bakes for 30 minutes.', timer: { name: 'casserole', min: 30 } },
      { text: 'Put on your oven mitts and take the casserole out.', off: 'oven' },
      { text: 'Let it cool for 5 minutes before serving.' },
    ],
  },
};

// Which page this is: the presenter dashboard (index.html) or Sheila's device screen (device.html).
const PAGE = (typeof document !== 'undefined' && document.body && document.body.dataset.page) || 'dashboard';
// Exactly one open window is the "engine": it runs the logic, voice and mic. Others mirror it.
let role = 'engine';
const chan = (typeof BroadcastChannel !== 'undefined' && typeof document !== 'undefined')
  ? new BroadcastChannel('speakeasy-kitchen') : null;

const CHIPS = [
  'Turn on the oven to 350', 'Yes', 'No', 'Is everything off?',
  'Set a cookie timer for 12 minutes', 'What timers are running?', 'Got it',
  "Let's make cookies", "What's next?", 'What was I doing?',
  'Turn on the skillet', "Yes, I'm still cooking", 'Turn off the skillet', 'Call David',
];

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

const state = {
  speed: 60,
  simNow: Date.now(),
  app: {},
  timers: [],
  recipe: null,       // { id, i }
  pending: null,      // { kind, question, yes, no, pick, expires, reasked }
  away: false,
  messages: [],
  stats: { shutoffs: 0, unanswered: 0 },
  settings: {
    limitMin: 45, graceMin: 5,
    contactName: 'David (son)', contactNumber: '(303) 555-0148',
    summaryDay: 'Sunday', summaryTime: '18:00',
  },
  lastSaid: '',
};

const DEFAULT_PRESET = { oven: 350, skillet: 'medium', kettle: 'boil' };
const LEVEL_ORDER = ['low', 'medium', 'medium-high', 'high'];

function freshAppliance(base) {
  return { ...base, on: false, value: null, preset: DEFAULT_PRESET[base.id], temp: ROOM_TEMP, onSince: null, checkSince: null,
           warning: null, reached: false, updated: Date.now() };
}
function resetAppliances() {
  for (const id of Object.keys(APPLIANCE_BASE)) state.app[id] = freshAppliance(APPLIANCE_BASE[id]);
}
resetAppliances();

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

const $ = (sel) => (typeof document === 'undefined' ? null : document.querySelector(sel));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function joinAnd(list) {
  if (list.length <= 1) return list.join('');
  return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
}
function plural(n, word) { return `${n} ${word}${n === 1 ? '' : 's'}`; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function simClock(ms = state.simNow) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function fmtDur(ms) {
  let s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const parts = [];
  if (h) parts.push(plural(h, 'hour'));
  if (m) parts.push(plural(m, 'minute'));
  if (s && !h && m < 10) parts.push(plural(s, 'second'));
  return parts.length ? joinAnd(parts) : 'less than a second';
}
function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(sec).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
function ago(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)} min ago`;
}

function descAsk(id, v) {   // "should I turn on the oven ___?"
  if (id === 'oven') return `to ${v} degrees`;
  if (id === 'skillet') return `to ${v.replace('-', ' ')} heat`;
  return 'to boil water';
}
function descNow(id, v) {   // "the oven is now on ___"
  if (id === 'oven') return `at ${v} degrees`;
  if (id === 'skillet') return `at ${v.replace('-', ' ')} heat`;
  return 'and heating water';
}
function targetTemp(a) {
  if (a.id === 'oven') return a.value;
  if (a.id === 'skillet') return LEVELS[a.value];
  return 212;
}
const onList = () => Object.values(state.app).filter((a) => a.on);

/* ------------------------------------------------------------------ */
/* Text normalisation + parsing                                        */
/* ------------------------------------------------------------------ */

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

function wordsToNumbers(text) {
  const out = [];
  let cur = null;
  const flush = () => { if (cur !== null) { out.push(String(cur)); cur = null; } };
  for (const w of text.split(/\s+/)) {
    if (w in ONES) {
      const v = ONES[w];
      if (cur === null) cur = v;
      else if (cur >= 20 && cur % 10 === 0 && cur % 100 !== 0 && v < 10) cur += v;
      else if (cur >= 100 && cur % 100 === 0) cur += v;
      else { flush(); cur = v; }
    } else if (w in TENS) {
      const v = TENS[w];
      if (cur === null) cur = v;
      else if (cur < 10) cur = cur * 100 + v;           // "three fifty" -> 350
      else if (cur >= 100 && cur % 100 === 0) cur += v;  // "three hundred fifty"
      else { flush(); cur = v; }
    } else if (w === 'hundred' && cur !== null) {
      cur *= 100;
    } else if (w === 'and' && cur !== null && cur >= 100) {
      // "three hundred and fifty"
    } else {
      flush();
      out.push(w);
    }
  }
  flush();
  return out.join(' ');
}

/** Lower-case, strip fillers, wake words, punctuation and stuttered repeats. */
function normalize(raw) {
  let t = String(raw).toLowerCase()
    .replace(/[’']/g, '')
    .replace(/-/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');
  t = t.replace(/\b(um+|uh+|uhm|erm|er|ah|hmm+|mm+)\b/g, ' ');
  t = t.replace(/^\s*(hey\s+|hi\s+|ok\s+|okay\s+)?(kitchen|speakeasy|speak easy)\b/, ' ');
  t = wordsToNumbers(t.replace(/\s+/g, ' ').trim());
  const toks = t.split(' ').filter((w, i, arr) => w && w !== arr[i - 1]); // "the the oven" -> "the oven"
  return toks.join(' ');
}

function isDangling(raw) {
  return /\b(the|a|an|to|for|and|at|my|of|is|set|turn|make|um|uh|er|please|on the|in)\s*$/i.test(raw.trim());
}

function findAppliance(t) {
  if (/\b(oven|toaster|broil)\b/.test(t)) return 'oven';
  if (/\b(kettle|water|tea)\b/.test(t)) return 'kettle';
  if (/\b(skillet|stove|burner|pan|frying|griddle|stovetop|range)\b/.test(t)) return 'skillet';
  return null;
}

function parseSetting(id, t) {
  if (id === 'oven') {
    const nums = (t.match(/\b\d{3}\b/g) || []).map(Number).filter((n) => n >= 150 && n <= 550);
    return nums.length ? nums[0] : 350;
  }
  if (id === 'skillet') {
    if (/medium high/.test(t)) return 'medium-high';
    if (/\blow\b/.test(t)) return 'low';
    if (/\bhigh\b/.test(t)) return 'high';
    if (/\bmedium\b/.test(t)) return 'medium';
    const n = (t.match(/\b\d{3}\b/) || [])[0];
    if (n) { // nearest named level
      return Object.keys(LEVELS).reduce((best, k) => Math.abs(LEVELS[k] - n) < Math.abs(LEVELS[best] - n) ? k : best, 'medium');
    }
    return 'medium';
  }
  return 'boil';
}

function parseDuration(t) {
  let ms = 0;
  const re = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/g;
  let m;
  while ((m = re.exec(t))) {
    const n = parseFloat(m[1]);
    const u = m[2][0];
    ms += n * (u === 'h' ? 3600000 : u === 'm' ? 60000 : 1000);
  }
  if (/\bhalf an hour\b/.test(t)) ms += 1800000;
  else if (/\b(an|1) hour and a half\b/.test(t)) ms += 1800000;
  if (!ms && /\ban hour\b/.test(t)) ms = 3600000;
  if (!ms && /\ba minute\b/.test(t)) ms = 60000;
  return ms || null;
}

const NAME_STOP = new Set(['set', 'start', 'make', 'add', 'a', 'an', 'the', 'my', 'new', 'please', 'can', 'you',
  'could', 'for', 'timer', 'timers', 'minute', 'minutes', 'hour', 'hours', 'second', 'seconds', 'cancel', 'stop',
  'delete', 'clear', 'remove', 'turn', 'off', 'end', 'another', 'one', 'me', 'how', 'much', 'time', 'is', 'on', 'what', 'whats']);

function timerName(t) {
  const toks = t.split(' ');
  const idx = toks.indexOf('timer');
  if (idx <= 0) return null;
  const name = [];
  for (let i = idx - 1; i >= 0 && name.length < 3; i--) {
    const w = toks[i];
    if (NAME_STOP.has(w) || /\d/.test(w)) break;
    name.unshift(w);
  }
  return name.length ? name.join(' ') : null;
}

function findRecipe(t) {
  if (/casserole/.test(t)) return 'casserole';
  if (/\b(pork|chops?|porkchops?)\b/.test(t)) return 'porkchops';
  if (/\b(cookies?|treats?|chocolate chip|dessert|sweets?)\b/.test(t)) return 'cookies';
  if (/\bchicken\b/.test(t)) return 'chicken';
  return null;
}

const YES = /\b(yes|yeah|yep|yup|sure|ok|okay|please|go ahead|do it|correct|right|alright|all right|sounds good|of course|absolutely|definitely)\b/;
const NO = /\b(no|nope|nah|dont|do not|not now|never ?mind|wait|not yet)\b/;
const ACK = /\b(ok|okay|got it|thanks|thank you|stop|i know|i heard|alright|all right|yes|heard you|im coming|on my way|turn it off|quiet)\b/;
const KNOWN = /\b(timer|timers|oven|kettle|skillet|stove|burner|everything|anything|recipe|make|cook|bake|next|help|call|status)\b/;

/* ------------------------------------------------------------------ */
/* Speech output                                                       */
/* ------------------------------------------------------------------ */

let hubVoiceOn = true;
let speaking = false;
let speakingCount = 0;
const liveUtterances = [];
let chosenVoice = null;

function pickVoice() {
  if (chosenVoice || !('speechSynthesis' in window)) return chosenVoice;
  const voices = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
  const prefs = [/aria.*natural/i, /jenny.*natural/i, /natural/i, /google us english/i, /zira/i, /samantha/i, /en-us/i];
  for (const p of prefs) {
    const v = voices.find((x) => p.test(x.name) || p.test(x.lang));
    if (v) { chosenVoice = v; break; }
  }
  return chosenVoice || voices[0] || null;
}

function setSpeaking(b) {
  speaking = b;
  if (b) stopRec();
  else setTimeout(() => { if (!speaking) startRec(); }, 350);
  updatePill();
}

/** Speak a line (calm 0.85x rate), show it, and log it. Resolves when finished. */
function say(text) {
  state.lastSaid = text;
  log('hub', text);
  uiEvent('hub', text);
  return new Promise((resolve) => {
    if (!hubVoiceOn || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTimeout(resolve, Math.min(6000, 600 + text.length * 40));
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.85;
    u.lang = 'en-US';
    const v = pickVoice();
    if (v) u.voice = v;
    liveUtterances.push(u); // keep a reference so Chrome doesn't drop onend
    speakingCount++;
    setSpeaking(true);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const i = liveUtterances.indexOf(u);
      if (i >= 0) liveUtterances.splice(i, 1);
      speakingCount = Math.max(0, speakingCount - 1);
      if (speakingCount === 0) setSpeaking(false);
      resolve();
    };
    u.onend = finish;
    u.onerror = finish;
    u.onstart = () => setTimeout(finish, 5000 + text.length * 120); // safety net if onend never fires
    setTimeout(finish, 60000);
    speechSynthesis.speak(u);
  });
}

/* Simple sounds via Web Audio */
let audioCtx = null;
function tone(freqs, dur = 0.18, gap = 0.06, vol = 0.18) {
  if (!audioCtx) return;
  let t = audioCtx.currentTime;
  for (const f of freqs) {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = f; o.type = 'sine';
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(t); o.stop(t + dur + 0.02);
    t += dur + gap;
  }
}
const chime = () => tone([784, 988, 1175], 0.22);
const alertTone = () => tone([880, 660, 880, 660], 0.16, 0.04, 0.22);
const smsPing = () => tone([1320, 1760], 0.1, 0.05, 0.12);

/* ------------------------------------------------------------------ */
/* Speech input                                                        */
/* ------------------------------------------------------------------ */

let rec = null, micWanted = false, recRunning = false;
let buffer = '', flushTimer = null;

function initRec() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return false;
  rec = new SR();
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  rec.onstart = () => { recRunning = true; updatePill(); };
  rec.onend = () => {
    recRunning = false; updatePill();
    if (micWanted && !speaking) setTimeout(startRec, 250);
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      micWanted = false;
      log('system', 'Microphone access was blocked. Allow it in the address bar, or type commands instead.');
    } else if (e.error === 'network') {
      micWanted = false;
      log('system', "Speech recognition needs an internet connection in this browser. Use the typed box instead.");
    } else if (e.error === 'audio-capture') {
      micWanted = false;
      log('system', 'No microphone was found. Use the typed box instead.');
    }
    updateMicBtn(); updatePill();
  };
  rec.onresult = onResult;
  return true;
}
function startRec() {
  if (!rec || !micWanted || recRunning || speaking) return;
  try { rec.start(); } catch (e) { /* already started */ }
}
function stopRec() {
  if (rec && recRunning) { try { rec.abort(); } catch (e) { /* ignore */ } }
}

function onResult(e) {
  if (speaking) return; // never react to our own voice
  let interim = '', finalText = '';
  for (let i = e.resultIndex; i < e.results.length; i++) {
    const r = e.results[i];
    if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
  }
  if (interim) {
    clearTimeout(flushTimer); // she's still talking: keep waiting
    showHeard((buffer + ' ' + interim).trim(), true);
  }
  if (finalText.trim()) {
    buffer = (buffer + ' ' + finalText).trim();
    showHeard(buffer, true);
    clearTimeout(flushTimer);
    // Patience: if the sentence trails off ("turn on the..."), wait longer for the rest.
    flushTimer = setTimeout(flushBuffer, isDangling(buffer) ? 2800 : 800);
  }
}
function flushBuffer() {
  const t = buffer;
  buffer = '';
  if (t) heard(t);
}

/* ------------------------------------------------------------------ */
/* Conversation                                                        */
/* ------------------------------------------------------------------ */

/** Sheila's input, by voice, typing, or the touchscreen. All go through the same rules. */
function heard(raw, via = 'voice') {
  raw = String(raw).trim();
  if (!raw) return;
  if (state.away) {
    log('system', `(Sheila is out of the kitchen, so the hub didn't get: "${raw}")`);
    return;
  }
  log(via === 'touch' ? 'touch' : 'user', raw);
  showHeard(raw, false);
  handleUtterance(raw);
  render();
}

function handleUtterance(raw) {
  const t = normalize(raw);
  if (!t) return;

  // 1. Safety checks take priority
  const warned = Object.values(state.app).filter((a) => a.warning);
  if (warned.length && handleWarningReply(t, warned)) return;

  // 2. An open yes/no or "which one?" question
  if (state.pending && handlePending(t, state.pending)) return;

  // 3. A ringing timer alarm
  const ringing = state.timers.filter((x) => x.ringing);
  if (ringing.length) {
    if (/\bnext\b/.test(t) && state.recipe) {
      state.timers = state.timers.filter((x) => !x.ringing); // moving on silences the alarm
    } else if (ACK.test(t)) {
      return ackTimers(ringing);
    }
  }

  // 4. Everything else
  handleCommand(t);
}

function handleWarningReply(t, warned) {
  const names = joinAnd(warned.map((a) => 'the ' + a.short));
  const keep = /still (cooking|using|here|need)|im (still )?(cooking|here|using)|keep (it|them) on|leave (it|them) on/.test(t);
  const off = /\b(turn (it|them)? ?off|shut|forgot|not cooking|im done|all done|off)\b/.test(t);
  if (keep || (!off && YES.test(t))) {
    for (const a of warned) { a.warning = null; a.checkSince = state.simNow; a.updated = Date.now(); }
    say(`Thank you, ${USER}. I'll leave ${names} on. I'll check again in ${state.settings.limitMin} minutes.`);
    return true;
  }
  if (off || NO.test(t)) {
    for (const a of warned) turnOff(a.id);
    say(`No problem. ${cap(names)} ${warned.length > 1 ? 'are' : 'is'} now off. Everything is safe.`);
    return true;
  }
  return false;
}

function handlePending(t, p) {
  if (Date.now() > p.expires) { state.pending = null; return false; }
  if (p.kind === 'confirm') {
    if (NO.test(t) && !/\b(yes|yeah)\b/.test(t)) { state.pending = null; p.no(); return true; }
    if (YES.test(t)) { state.pending = null; p.yes(); return true; }
    if (KNOWN.test(t) || p.reasked) { state.pending = null; return false; } // she moved on to something else
    p.reasked = true;
    say(`Take your time, ${USER}. ${p.question} You can just say yes or no.`);
    return true;
  }
  if (p.kind === 'which') {
    const id = findAppliance(t);
    if (id) { state.pending = null; p.pick(id); return true; }
    if (NO.test(t)) { state.pending = null; say('Alright, never mind.'); return true; }
    state.pending = null;
    return false;
  }
  if (p.kind === 'timer') {
    const tm = state.timers.find((x) => t.includes(x.name));
    if (tm) { state.pending = null; p.pick(tm); return true; }
    state.pending = null;
    return false;
  }
  return false;
}

function confirm(question, yes, no) {
  state.pending = { kind: 'confirm', question, yes, no, expires: Date.now() + PENDING_TTL_MS, reasked: false };
  return say(question);
}

function handleCommand(t) {
  // Emergencies
  if (/\b(fire|smoke|emergency)\b|help me/.test(t)) return emergency();

  // Help
  if (/\b(help|what can you do|what can i say|what do i say)\b/.test(t)) return help();

  // Repeat the last thing the hub said
  if (/\b(say that again|what did you say|repeat that|come again|pardon)\b/.test(t) && !state.recipe) {
    return say(state.lastSaid || `I'm here, ${USER}.`);
  }

  // Phone
  if (/\bcall\b/.test(t)) return callCaregiver();

  // Timers ("turn off the cookie timer" must not turn off an appliance)
  if (/\btimers?\b|remind me in|how much time|how long (is )?left/.test(t)) return timerCommand(t);

  // Recipes
  if (state.recipe) {
    if (/\b(stop|end|quit|cancel|close|exit)\b.*\b(recipe|cooking)\b|\bim done cooking\b/.test(t)) return stopRecipe();
    if (/\b(go back|back up|previous|last step|step before)\b/.test(t)) return stepBack();
    if (/what was i doing|where was i|\brepeat\b|say (that|it) again|what step|which step|what do i do|come again|what did you say/.test(t)) return presentStep(true);
    if (/\b(next|continue|move on|done with that|i did it|finished that|ready)\b/.test(t)) return stepNext();
  }
  if (/what (recipes|can i (make|cook|bake))|\brecipes\b|cookbook/.test(t)) return listRecipes();
  const rid = findRecipe(t);
  if (rid && /\b(make|cook|bake|start|recipe|lets|want|guide|how do i)\b/.test(t)) return startRecipe(rid);
  if (!state.recipe && /whats next|next step|what was i doing|where was i/.test(t)) {
    return say(`We're not following a recipe right now, ${USER}. You can say, "Let's make cookies."`);
  }

  // Status questions ("Is everything off?", "Is the oven on?")
  if (/^(is|are|did|was|do|does|have|has)\b|\b(anything on|everything off|still on|left on|all off|whats on)\b/.test(t)) {
    return statusQuery(t);
  }

  // Appliance control
  const id = findAppliance(t);
  const act = /\b(off|shut|kill|stop)\b/.test(t) ? 'off'
    : /\b(on|start|heat|preheat|boil|warm|set|change|turn up|turn down)\b/.test(t) ? 'on' : null;

  if (act === 'off' && /\b(everything|all|every)\b/.test(t)) return allOff();
  if (act === 'off') {
    if (id) return turnOffSpeak(id);
    const on = onList();
    if (on.length === 1) return turnOffSpeak(on[0].id);
    if (!on.length) return say(`Everything is already off, ${USER}. You're all set.`);
    return askWhich('off', t);
  }
  if (act === 'on') {
    if (id) return requestOn(id, parseSetting(id, t));
    return askWhich('on', t);
  }
  if (id) return applianceStatus(id);

  // Small talk
  if (/\bthank/.test(t)) return say(`You're welcome, ${USER}.`);
  if (/\b(hello|hi|hey|good (morning|afternoon|evening))\b/.test(t)) return say(`Hello, ${USER}. I'm here whenever you need me.`);
  if (/how are you/.test(t)) return say(`I'm doing well, thank you, ${USER}. Everything in the kitchen is under control.`);

  return say(`I'm sorry, ${USER}, I didn't quite catch that. Take your time. You can say things like "Is everything off?" or "Set a timer for 10 minutes."`);
}

/* ---------- Appliances ---------- */

function turnOn(id, value) {
  const a = state.app[id];
  a.on = true;
  a.value = value;
  a.preset = value;
  a.onSince = a.onSince ?? state.simNow;
  a.checkSince = state.simNow;
  a.warning = null;
  a.reached = false;
  a.updated = Date.now();
}
function turnOff(id) {
  const a = state.app[id];
  a.on = false;
  a.value = null;
  a.onSince = null;
  a.checkSince = null;
  a.warning = null;
  a.reached = false;
  a.updated = Date.now();
}

function requestOn(id, value) {
  const a = state.app[id];
  if (a.on && a.value === value) return say(`The ${a.short} is already on ${descNow(id, value)}, ${USER}.`);
  const q = a.on
    ? `${USER}, should I change the ${a.short} ${descAsk(id, value)}?`
    : `${USER}, should I turn on the ${a.short} ${descAsk(id, value)}?`;
  return confirm(q,
    () => { turnOn(id, value); say(`The ${a.short} is now on ${descNow(id, value)}.`); },
    () => say(`Okay, I'll leave the ${a.short} ${a.on ? 'as it is' : 'off'}.`));
}

function turnOffSpeak(id) {
  const a = state.app[id];
  if (!a.on) return say(`The ${a.short} is already off, ${USER}.`);
  turnOff(id);
  const allOffNow = !onList().length;
  return say(`The ${a.short} is now off.${allOffNow ? ' Everything in the kitchen is off.' : ''}`);
}

function allOff() {
  const wasOn = onList().length;
  for (const id of Object.keys(state.app)) turnOff(id);
  return say(wasOn
    ? `${USER}, I've turned everything off. All appliances are currently off. Everything is safe.`
    : `${USER}, all appliances are already off. Everything is safe.`);
}

function askWhich(action, t) {
  state.pending = {
    kind: 'which', expires: Date.now() + PENDING_TTL_MS,
    pick: (id) => (action === 'off' ? turnOffSpeak(id) : requestOn(id, parseSetting(id, t))),
  };
  return say(`Which one, ${USER}: the oven, the kettle, or the skillet?`);
}

function describeOn(a) {
  if (a.id === 'kettle') return 'the kettle is heating water';
  return `the ${a.short} is on ${descNow(a.id, a.value)}`;
}

function reassure() {
  const on = onList();
  if (!on.length) return say(`${USER}, all appliances are currently off. Everything is safe.`);
  const others = Object.keys(state.app).length - on.length;
  const q = `${USER}, ${joinAnd(on.map(describeOn))}.${others ? ' Everything else is off.' : ''} Would you like me to turn ${on.length > 1 ? 'them' : 'it'} off?`;
  return confirm(q,
    () => { for (const a of on) turnOff(a.id); say(`Done. All appliances are currently off. Everything is safe, ${USER}.`); },
    () => say(`Okay, I'll leave ${on.length > 1 ? 'them' : 'it'} on. I'm keeping an eye on things.`));
}

function applianceStatus(id) {
  const a = state.app[id];
  if (!a.on) return say(`The ${a.short} is off, ${USER}.`);
  return confirm(`Yes, ${USER}, ${describeOn(a)}. Would you like me to turn it off?`,
    () => { turnOff(id); say(`The ${a.short} is now off.`); },
    () => say(`Okay, I'll leave the ${a.short} on.`));
}

function statusQuery(t) {
  const id = findAppliance(t);
  return id ? applianceStatus(id) : reassure();
}

function emergency() {
  for (const id of Object.keys(state.app)) turnOff(id);
  alertTone();
  sendSms(`SpeakEasy Alert: Mom asked for help in the kitchen at ${simClock()}. Every appliance has been turned off. Please give her a call.`, 'alert');
  return say(`${USER}, I've turned off every appliance. You are safe. I'm letting ${CAREGIVER} know right now.`);
}

function help() {
  return say(`I can turn the oven, kettle, or skillet on and off. I can set timers, tell you if everything is off, guide you through a recipe, or call ${CAREGIVER}. Just ask me in your own words.`);
}

/* ---------- Timers ---------- */

let timerSeq = 0;

function timerCommand(t) {
  if (/\b(cancel|stop|delete|clear|remove|turn off|end)\b/.test(t)) return cancelTimer(t);
  const ms = parseDuration(t);
  if (ms) return setTimer(timerName(t) || defaultTimerName(), ms);
  if (/\b(what|which|how|list|any|running|left|check)\b/.test(t)) return listTimers();
  return say(`How long should the timer be, ${USER}? For example, say "Set a timer for 10 minutes."`);
}

function defaultTimerName() {
  if (state.recipe) {
    const s = RECIPES[state.recipe.id].steps[state.recipe.i];
    if (s.timer) return s.timer.name;
  }
  return 'kitchen';
}

function setTimer(name, ms) {
  state.timers = state.timers.filter((x) => x.name !== name);
  state.timers.push({ id: ++timerSeq, name, total: ms, endSim: state.simNow + ms, ringing: false, lastRing: 0 });
  return say(`Okay, ${USER}. Your ${name} timer is set for ${fmtDur(ms)}.`);
}

function listTimers() {
  const ts = state.timers;
  if (!ts.length) return say(`You don't have any timers running, ${USER}.`);
  const parts = ts.map((x) => x.ringing
    ? `the ${x.name} timer is done`
    : `the ${x.name} timer has ${fmtDur(x.endSim - state.simNow)} left`);
  return say(`You have ${plural(ts.length, 'timer')}. ${cap(joinAnd(parts))}.`);
}

function cancelTimer(t) {
  const ts = state.timers;
  if (!ts.length) return say(`You don't have any timers running, ${USER}.`);
  const named = ts.find((x) => t.includes(x.name));
  const target = named || (ts.length === 1 ? ts[0] : null);
  if (target) {
    state.timers = ts.filter((x) => x !== target);
    return say(`Okay. I've cancelled the ${target.name} timer.`);
  }
  state.pending = {
    kind: 'timer', expires: Date.now() + PENDING_TTL_MS,
    pick: (tm) => { state.timers = state.timers.filter((x) => x !== tm); say(`Okay. I've cancelled the ${tm.name} timer.`); },
  };
  return say(`Which timer should I cancel? You have ${joinAnd(ts.map((x) => 'the ' + x.name + ' timer'))}.`);
}

function ackTimers(ringing) {
  state.timers = state.timers.filter((x) => !x.ringing);
  const names = joinAnd(ringing.map((x) => x.name));
  return say(`Got it. I've stopped the ${names} timer alarm.${state.recipe ? ' When you\'re ready, say "what\'s next."' : ''}`);
}

function ringTimer(tm, first) {
  tm.lastRing = Date.now();
  chime();
  if (first) {
    const extra = state.recipe ? ' Let me know you heard me, then say "what\'s next."' : ' Let me know you heard me.';
    say(`${USER}, your ${tm.name} timer is done.${extra}`);
  } else {
    say(`${USER}, a reminder: your ${tm.name} timer is finished.`);
  }
}

/* ---------- Recipes ---------- */

function listRecipes() {
  const names = Object.values(RECIPES).map((r) => r.name);
  return say(`I can guide you through ${joinAnd(names)}. Just say, "Let's make cookies."`);
}

function startRecipe(id) {
  const r = RECIPES[id];
  state.recipe = { id, i: 0 };
  say(`Let's make ${r.name}. There are ${r.steps.length} steps, and I'll give you one at a time. Say "what's next" to move on, or "what was I doing" to hear a step again.`);
  return presentStep(false);
}

function presentStep(isRepeat) {
  const { id, i } = state.recipe;
  const r = RECIPES[id];
  const s = r.steps[i];
  let text = `${isRepeat ? `You're making ${r.name}. ` : ''}Step ${i + 1} of ${r.steps.length}. ${s.text}`;
  const isLast = i === r.steps.length - 1;
  const after = isLast ? ` That's the last step. ${r.done}` : '';

  if (s.heat) {
    const a = state.app[s.heat.id];
    if (a.on && a.value === s.heat.value) {
      text += ` The ${a.short} is already on ${descNow(a.id, a.value)}.`;
    } else {
      return confirm(`${text} Would you like me to turn on the ${a.short} ${descAsk(a.id, s.heat.value)}?`,
        () => { turnOn(a.id, s.heat.value); say(`The ${a.short} is now on ${descNow(a.id, s.heat.value)}. I'll tell you when it's ready. Say "what's next" when you are.`); },
        () => say('Okay. Say "what\'s next" when you\'re ready.'));
    }
  }
  if (s.timer && !state.timers.some((x) => x.name === s.timer.name && !x.ringing)) {
    return confirm(`${text} Shall I set a ${s.timer.min} minute ${s.timer.name} timer?`,
      () => setTimer(s.timer.name, s.timer.min * 60000),
      () => say('Okay. Say "what\'s next" when you\'re ready.'));
  }
  if (s.off) {
    const a = state.app[s.off];
    if (a.on) {
      return confirm(`${text} Remember to turn off the ${a.short}. Shall I turn it off now?`,
        () => { turnOff(a.id); say(`The ${a.short} is now off. Nice work, ${USER}.${after}`); },
        () => say(`Okay. Please remember, the ${a.short} is still on.${after}`));
    }
    text += ` The ${a.short} is already off.`;
  }
  return say(text + after);
}

function stepNext() {
  const r = RECIPES[state.recipe.id];
  if (state.recipe.i < r.steps.length - 1) {
    state.recipe.i++;
    return presentStep(false);
  }
  return finishRecipe();
}

function stepBack() {
  if (state.recipe.i === 0) return presentStep(true); // already on the first step: just repeat it
  state.recipe.i--;
  return presentStep(false);
}

function finishRecipe() {
  const r = RECIPES[state.recipe.id];
  state.recipe = null;
  const on = onList();
  if (!on.length) return say(`You've finished the ${r.name}. All appliances are off. Everything is safe.`);
  return confirm(`You've finished the ${r.name}. One more thing: ${joinAnd(on.map(describeOn))}. Shall I turn ${on.length > 1 ? 'them' : 'it'} off?`,
    () => { for (const a of on) turnOff(a.id); say('Done. All appliances are currently off. Everything is safe.'); },
    () => say(`Okay, I'll leave ${on.length > 1 ? 'them' : 'it'} on.`));
}

function stopRecipe() {
  const r = RECIPES[state.recipe.id];
  state.recipe = null;
  const on = onList();
  return say(`Okay, I've closed the ${r.name} recipe.${on.length ? ` Just so you know, ${joinAnd(on.map(describeOn))}.` : ''}`);
}

/* ---------- Caregiver ---------- */

function sendSms(text, kind = 'info') {
  state.messages.push({ text, kind, time: simClock() });
  log('sms', `To ${state.settings.contactName} ${state.settings.contactNumber}: ${text}`);
  smsPing();
  renderMessages();
  uiEvent('sms', text);
  broadcastState(); // so the phone shows the new text right away
}

function callCaregiver() {
  uiEvent('call');
  return say(`Calling ${CAREGIVER} now.`);
}

function sendWeeklySummary() {
  const { shutoffs, unanswered } = state.stats;
  const body = (!shutoffs && !unanswered)
    ? 'No issues this week. Mom\'s kitchen was safe all week.'
    : `This week: ${plural(shutoffs, 'automatic shutoff')}, ${plural(unanswered, 'unanswered safety check')}. All appliances are currently ${onList().length ? 'being monitored' : 'off'}.`;
  sendSms(`SpeakEasy Weekly Summary: ${body} (No detailed activity log is kept, to respect Mom's privacy.)`, 'summary');
  state.stats = { shutoffs: 0, unanswered: 0 };
}

/* ------------------------------------------------------------------ */
/* Simulation loop                                                     */
/* ------------------------------------------------------------------ */

let lastReal = Date.now();

function tick() {
  if (role !== 'engine') return; // a mirrored window only displays what the engine sends
  const now = Date.now();
  const dtReal = now - lastReal;
  lastReal = now;
  const dtSim = dtReal * state.speed;
  state.simNow += dtSim;
  const dtMin = dtSim / 60000;

  for (const a of Object.values(state.app)) {
    // Temperature model
    const goal = a.on ? targetTemp(a) : ROOM_TEMP;
    const tau = a.on ? a.tau : 10;
    a.temp += (goal - a.temp) * (1 - Math.exp(-dtMin / tau));

    if (!a.on) continue;

    if (a.id === 'kettle' && a.temp >= 208) {
      turnOff('kettle');
      chime();
      say(`${USER}, the kettle has boiled and turned itself off.`);
      continue;
    }
    if (!a.reached && a.id !== 'kettle' && a.temp >= targetTemp(a) - 4) {
      a.reached = true;
      say(a.id === 'oven' ? `The oven has reached ${a.value} degrees.` : 'The skillet is hot and ready.');
    }

    // Safety monitor (Story 5)
    const limit = state.settings.limitMin * 60000;
    const grace = state.settings.graceMin * 60000;
    if (!a.warning && state.simNow - a.checkSince >= limit) {
      fireWarning(a);
    } else if (a.warning && a.warning.realEnd !== null) {
      const simOk = state.simNow - a.warning.simAt >= grace;
      const realOk = now - a.warning.realEnd >= MIN_REAL_GRACE_MS;
      if (simOk && realOk) autoShutoff(a);
    }
  }

  // Timers (Story 2)
  for (const tm of state.timers) {
    if (!tm.ringing && state.simNow >= tm.endSim) {
      tm.ringing = true;
      ringTimer(tm, true);
    } else if (tm.ringing && !speaking && now - tm.lastRing > TIMER_REPEAT_MS) {
      ringTimer(tm, false);
    }
  }

  if (state.pending && now > state.pending.expires) state.pending = null;

  render();
  broadcastState();
}

function fireWarning(a) {
  state.pending = null;
  a.warning = { simAt: state.simNow, realEnd: null };
  const mins = Math.round((state.simNow - a.onSince) / 60000);
  alertTone();
  say(`${USER}, the ${a.short} has been on for ${mins} minutes. Are you still cooking?`)
    .then(() => { if (a.warning) a.warning.realEnd = Date.now(); });
}

function autoShutoff(a) {
  const mins = Math.round((state.simNow - a.onSince) / 60000);
  turnOff(a.id);
  state.stats.shutoffs++;
  state.stats.unanswered++;
  say(`The ${a.short} is powered off now, ${USER}. Everything is completely safe.`);
  sendSms(`SpeakEasy Alert: Mom's ${a.name.toLowerCase()} was on for ${mins} min and a safety check went unanswered. It was automatically turned off at ${simClock()}. The kitchen is now safe.`, 'alert');
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

let activeTab = 'messages';
let unread = 0;

function buildAppliances() {
  const wrap = $('#appliances');
  wrap.innerHTML = Object.values(state.app).map((a) => `
    <div class="appliance card" id="app-${a.id}">
      <div class="halo">${ICONS[a.id]}</div>
      <div class="a-name">${a.name}</div>
      <div class="a-state">OFF</div>
      <div class="a-detail"></div>
      <div class="a-time"></div>
      <div class="a-controls ${a.id === 'kettle' ? 'hidden' : ''}">
        <button type="button" class="step-btn" data-adjust="-1" data-id="${a.id}" aria-label="Lower">−</button>
        <div class="a-set"></div>
        <button type="button" class="step-btn" data-adjust="1" data-id="${a.id}" aria-label="Raise">+</button>
      </div>
      <button type="button" class="power-btn" data-power="${a.id}">Turn on</button>
      <div class="a-warn"></div>
    </div>`).join('');
}

function presetLabel(a) {
  if (a.id === 'oven') return `${a.preset}°F`;
  if (a.id === 'skillet') return cap(a.preset.replace('-', ' '));
  return 'Boil';
}

/** −/+ on the touchscreen. Off: changes the preset. On: changes the heat right away and says so. */
function adjustSetting(id, dir) {
  const a = state.app[id];
  if (id === 'oven') {
    a.preset = Math.min(500, Math.max(200, a.preset + dir * 25));
  } else if (id === 'skillet') {
    const i = LEVEL_ORDER.indexOf(a.preset);
    a.preset = LEVEL_ORDER[Math.min(LEVEL_ORDER.length - 1, Math.max(0, i + dir))];
  } else return;
  if (a.on && a.value !== a.preset) {
    a.value = a.preset;
    a.reached = false;
    a.updated = Date.now();
    clearTimeout(adjustSetting.t); // only speak once the taps settle
    adjustSetting.t = setTimeout(() => say(`The ${a.short} is now set ${descNow(id, a.value)}.`), 900);
  }
  render();
}

function powerPhrase(a) {
  if (a.on) return `Turn off the ${a.short}`;
  if (a.id === 'oven') return `Turn on the oven to ${a.preset}`;
  if (a.id === 'skillet') return `Turn on the skillet on ${a.preset.replace('-', ' ')}`;
  return 'Turn on the kettle';
}

/** Context-aware touch buttons: they always match what the hub is waiting for. */
function touchButtons() {
  const warned = Object.values(state.app).filter((a) => a.warning);
  if (warned.length) {
    return { prompt: `Safety check: is the ${warned[0].short} still in use?`, buttons: [
      ['keep', "I'm still cooking", "Yes, I'm still cooking"],
      ['off', 'Turn it off', 'Turn it off'],
    ] };
  }
  const p = state.pending;
  if (p && p.kind === 'confirm') {
    return { prompt: p.question, buttons: [['yes', 'Yes', 'Yes'], ['no', 'No', 'No']] };
  }
  if (p && p.kind === 'which') {
    return { prompt: 'Which appliance?', buttons: Object.values(state.app).map((a) => ['primary', a.name, a.short]) };
  }
  if (p && p.kind === 'timer') {
    return { prompt: 'Which timer?', buttons: state.timers.map((x) => ['primary', cap(x.name), `the ${x.name} timer`]) };
  }
  const buttons = [];
  if (state.timers.some((x) => x.ringing)) buttons.push(['alarm', 'Stop timer alarm', 'Got it']);
  if (state.recipe) {
    buttons.push(['', 'Back', 'Go back'], ['', 'Repeat step', 'What was I doing?'], ['primary', 'Next step', "What's next?"]);
  }
  buttons.push(['primary', 'Is everything off?', 'Is everything off?']);
  if (state.timers.length) buttons.push(['', 'My timers', 'What timers are running?']);
  if (!state.recipe) buttons.push(['', 'Recipes', 'What recipes can I make?']);
  buttons.push(['', `Call ${CAREGIVER}`, `Call ${CAREGIVER}`]);
  return { prompt: '', buttons };
}

function renderTouchPanel() {
  const el = $('#touchPanel');
  if (!el) return;
  const { prompt, buttons } = touchButtons();
  const key = prompt + '|' + buttons.map((b) => b[1]).join('|');
  if (el.dataset.key === key) return; // don't rebuild under a finger mid-tap
  el.dataset.key = key;
  el.innerHTML = (prompt ? `<div class="touch-prompt">${esc(prompt)}</div>` : '') +
    buttons.map(([cls, label, phrase]) =>
      `<button type="button" class="tbtn ${cls}" data-say="${esc(phrase)}">${esc(label)}</button>`).join('');
}

function render() {
  if (typeof document === 'undefined' || !$('#appliances')) return;

  for (const a of Object.values(state.app)) {
    const card = $(`#app-${a.id}`);
    if (!card) continue;
    const halo = card.querySelector('.halo');
    const st = card.querySelector('.a-state');
    const heating = a.on && a.temp < targetTemp(a) - 4;
    halo.className = 'halo ' + (a.warning ? 'warn' : !a.on ? '' : heating ? 'heating' : 'hot');
    st.className = 'a-state ' + (!a.on ? '' : heating ? 'heating' : 'on');
    st.textContent = !a.on ? 'OFF' : heating ? 'HEATING' : 'ON';
    const t = Math.round(a.temp);
    let detail;
    if (!a.on) detail = t > 110 ? `Cooling down · ${t}°F` : 'Cool';
    else if (a.id === 'oven') detail = `Set to ${a.value}°F · now ${t}°F`;
    else if (a.id === 'skillet') detail = `${cap(a.value.replace('-', ' '))} heat · ${t}°F`;
    else detail = `Boiling water · ${t}°F`;
    card.querySelector('.a-detail').textContent = detail;
    card.querySelector('.a-time').textContent = a.on ? `On for ${fmtDur(state.simNow - a.onSince).replace(/ and .*/, '')}` : '';
    card.querySelector('.a-set').textContent = presetLabel(a);
    const pb = card.querySelector('.power-btn');
    pb.textContent = a.on ? 'Turn off' : 'Turn on';
    pb.classList.toggle('is-on', a.on);
    card.classList.toggle('warning', !!a.warning);
    if (a.warning) {
      const simLeftReal = Math.max(0, (state.settings.graceMin * 60000 - (state.simNow - a.warning.simAt)) / state.speed);
      const floorLeft = a.warning.realEnd === null ? MIN_REAL_GRACE_MS : Math.max(0, MIN_REAL_GRACE_MS - (Date.now() - a.warning.realEnd));
      const secs = Math.ceil(Math.max(simLeftReal, floorLeft) / 1000);
      card.querySelector('.a-warn').textContent = `Safety check: turning off in ${secs}s unless Sheila answers`;
    }
  }

  // Timers
  const tEl = $('#timers');
  tEl.innerHTML = state.timers.length
    ? state.timers.map((x) => {
        const left = x.endSim - state.simNow;
        const pct = x.ringing ? 100 : Math.min(100, 100 * (1 - left / x.total));
        return `<div class="timer-row ${x.ringing ? 'ringing' : ''}">
          <div class="timer-top"><span>${esc(cap(x.name))} timer</span><span class="timer-left">${x.ringing ? 'DONE' : fmtClock(left)}</span></div>
          <div class="bar"><span style="width:${pct}%"></span></div></div>`;
      }).join('')
    : '<div class="empty">No timers. Try "Set a cookie timer for 12 minutes."</div>';

  // Recipe
  const rEl = $('#recipe');
  if (state.recipe) {
    const r = RECIPES[state.recipe.id];
    const s = r.steps[state.recipe.i];
    const key = `${state.recipe.id}:${state.recipe.i}`;
    if (rEl.dataset.key !== key) {
      rEl.dataset.key = key;
      rEl.innerHTML = `<div class="recipe-name">${esc(cap(r.name))}</div>
        <div class="recipe-step">Step ${state.recipe.i + 1} of ${r.steps.length}</div>
        <div class="recipe-text">${esc(s.text)}</div>
        <div class="recipe-hint">Say "What's next?", "What was I doing?", or "Go back"</div>`;
    }
  } else if (rEl.dataset.key !== 'none') {
    rEl.dataset.key = 'none';
    rEl.innerHTML = `<div class="empty">No recipe in progress. Try "Let's make cookies".<br>
      Available: ${Object.values(RECIPES).map((r) => esc(r.name)).join(', ')}.</div>`;
  }

  // Caregiver status page (Story 7)
  const statusEl = $('#status');
  if (statusEl) statusEl.innerHTML = Object.values(state.app).map((a) => `
    <div class="status-row">
      <span class="dot ${a.on ? 'on' : ''}"></span>
      <div><div class="status-name">${a.name}: ${a.on ? 'ON' : 'Off'}</div>
      <div class="status-sub">${a.warning ? 'Safety check in progress · ' : ''}Updated ${ago(a.updated)}</div></div>
    </div>`).join('') + `
    <div class="status-meta">
      Hub: online · Safety check after ${state.settings.limitMin} min · Auto-off after ${state.settings.graceMin} min with no answer<br>
      Weekly summary: ${state.settings.summaryDay}s at ${fmtTime(state.settings.summaryTime)}<br>
      No cameras and no activity log. You only see on/off status.
    </div>`;

  renderTouchPanel();
  const clockText = simClock();
  for (const sel of ['#simClock', '#deviceClock']) { const el = $(sel); if (el) el.textContent = clockText; }
  const greet = $('#deviceGreeting');
  if (greet) {
    const h = new Date(state.simNow).getHours();
    greet.textContent = `Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}, ${USER}`;
  }
  const badge = $('#badge');
  if (badge) {
    badge.hidden = !unread;
    badge.textContent = unread;
  }
  updatePill();
}

function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(); d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function renderMessages() {
  const el = $('#messages');
  if (!el) return;
  el.innerHTML = state.messages.length
    ? state.messages.slice().reverse().map((m) => `
        <div class="sms ${m.kind}">
          <div class="sms-from"><span>SpeakEasy Kitchen</span><span>${esc(m.time)}</span></div>
          ${esc(m.text)}
        </div>`).join('')
    : '<div class="empty">No texts. SpeakEasy only texts you when something goes wrong, plus a short weekly summary.</div>';
}

/* ------------------------------------------------------------------ */
/* Screen updates. The engine window applies these locally and         */
/* broadcasts them, so a mirrored window shows the same thing.         */
/* ------------------------------------------------------------------ */

function uiEvent(kind, payload) {
  applyUi(kind, payload);
  if (role === 'engine' && chan) chan.postMessage({ type: 'ui', kind, payload });
}

function applyUi(kind, p) {
  if (typeof document === 'undefined') return;
  if (kind === 'hub') {
    const el = $('#hubSays');
    if (el) el.textContent = p;
  } else if (kind === 'heard') {
    const el = $('#heard');
    if (el) { el.textContent = p.text || '—'; el.classList.toggle('interim', !!p.interim); }
  } else if (kind === 'log') {
    appendLog(p.who, p.text, p.time);
  } else if (kind === 'sms') {
    showBanner(p);
    if ($('#messages') && activeTab !== 'messages') unread++;
  } else if (kind === 'call') {
    const cs = $('#callScreen');
    if (cs) {
      cs.hidden = false;
      clearTimeout(applyUi.callT);
      applyUi.callT = setTimeout(() => { cs.hidden = true; }, 9000);
    }
  }
}

function showBanner(text) {
  const b = $('#phoneBanner');
  if (!b) return;
  b.innerHTML = `<b>SpeakEasy Kitchen · now</b>${esc(text)}`;
  b.classList.add('show');
  clearTimeout(showBanner.t);
  showBanner.t = setTimeout(() => b.classList.remove('show'), 5000);
}

function showHeard(text, interim) {
  uiEvent('heard', { text, interim: !!interim });
}

function log(who, text) {
  uiEvent('log', { who, text, time: simClock() });
}

function appendLog(who, text, time) {
  const ol = $('#log');
  if (!ol) return;
  const label = { user: 'Sheila', touch: 'Sheila (tap)', hub: 'Hub', sms: 'Text', system: 'Note' }[who];
  const li = document.createElement('li');
  li.className = 'l-' + who;
  li.innerHTML = `<span class="who">${label}</span><span>${esc(text)}</span><time>${esc(time)}</time>`;
  ol.appendChild(li);
  while (ol.children.length > 200) ol.removeChild(ol.firstChild);
  ol.scrollTop = ol.scrollHeight;
}

function localStatus() {
  return { speaking, recRunning, micWanted, hubVoiceOn, page: PAGE };
}
function currentStatus() {
  return role === 'engine' ? localStatus() : remoteStatus;
}

function updatePill() {
  const p = $('#micPill');
  if (!p) return;
  const s = currentStatus();
  let cls = '', txt = 'Mic off';
  if (!s) { txt = 'Hub not running'; }
  else if (state.away) { cls = 'away'; txt = 'Sheila is away'; }
  else if (s.speaking) { cls = 'speaking'; txt = 'Speaking'; }
  else if (s.recRunning) { cls = 'listening'; txt = 'Listening'; }
  else if (s.micWanted) { txt = 'Starting mic…'; }
  p.className = 'pill ' + cls;
  p.textContent = txt;
  updateMicBtn();
}
function updateMicBtn() {
  const s = currentStatus() || {};
  const b = $('#micBtn');
  if (b) b.textContent = s.micWanted ? 'Stop listening' : 'Start listening';
  const v = $('#voiceBtn');
  if (v) v.textContent = `Hub voice: ${s.hubVoiceOn === false ? 'off' : 'on'}`;
  const note = $('#roleNote');
  if (note) {
    note.textContent = role === 'engine' ? 'Hub is running in this window'
      : s.page === 'device' ? "Hub is running on Sheila's device screen" : 'Hub is running in another window';
  }
}

/* ------------------------------------------------------------------ */
/* Two windows: one "engine" runs the hub, the others mirror it        */
/* ------------------------------------------------------------------ */

let remoteStatus = null;
let claiming = false;
let sawEngine = false;
let micWasWanted = false;

function snapshot() {
  return JSON.parse(JSON.stringify(state)); // drops the yes/no callbacks, which can't be sent
}

function broadcastState() {
  if (chan && role === 'engine') chan.postMessage({ type: 'state', state: snapshot(), status: localStatus() });
}

function applySnapshot(s) {
  const before = state.messages.length;
  Object.assign(state, s);
  if (state.messages.length !== before) renderMessages();
  render();
  syncControls();
}

/** Keep the dashboard's controls showing the real values when another window runs the hub. */
function syncControls() {
  const set = (el, prop, v) => { if (el && document.activeElement !== el && el[prop] !== v) el[prop] = v; };
  set($('#speedSel'), 'value', String(state.speed));
  set($('#awayToggle'), 'checked', !!state.away);
  const form = $('#settingsForm');
  if (form) for (const [k, v] of Object.entries(state.settings)) set(form.elements[k], 'value', String(v));
}

function becomeEngine(snap) {
  if (snap) applySnapshot(snap);
  state.pending = null;
  for (const a of Object.values(state.app)) {
    if (a.warning && a.warning.realEnd === null) a.warning.realEnd = Date.now();
  }
  role = 'engine';
  remoteStatus = null;
  lastReal = Date.now();
  renderMessages();
  render();
}

function becomeMirror() {
  role = 'mirror';
  micWasWanted = micWanted;
  micWanted = false;
  stopRec();
  clearTimeout(flushTimer);
  buffer = '';
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.cancel();
  speaking = false;
  speakingCount = 0;
  if (PAGE === 'dashboard') { const ov = $('#startOverlay'); if (ov) ov.classList.add('hidden'); }
  updatePill();
}

function startVoice(greeting) {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } }
  if (initRec() || rec) {
    micWanted = true;
    startRec();
  } else {
    log('system', "This browser can't do speech recognition. Use Chrome or Edge, or use touch and typing.");
  }
  updatePill();
  if (greeting) say(greeting);
}

if (chan) {
  chan.onmessage = (e) => {
    const m = e.data || {};
    switch (m.type) {
      case 'ping-engine':
        if (role === 'engine') chan.postMessage({ type: 'engine-here' });
        break;
      case 'engine-here':
        sawEngine = true;
        break;
      case 'claim': // the device screen is taking over the hub
        if (role === 'engine') {
          chan.postMessage({ type: 'handoff', state: snapshot() });
          becomeMirror();
          log('system', "Sheila's device screen is now running the hub.");
        }
        break;
      case 'handoff':
        if (claiming) {
          claiming = false;
          becomeEngine(m.state);
          startVoice(`Hello, ${USER}. I'm ready when you are.`);
        }
        break;
      case 'release': // the device screen closed: the dashboard takes the hub back
        if (PAGE === 'dashboard' && role === 'mirror') {
          becomeEngine(m.state);
          log('system', 'The device screen closed, so the hub is running in this window again.');
          if (micWasWanted) startVoice(null);
        }
        break;
      case 'state':
        if (role === 'mirror') { remoteStatus = m.status; applySnapshot(m.state); }
        break;
      case 'ui':
        if (role === 'mirror') applyUi(m.kind, m.payload);
        break;
      case 'cmd':
        if (role === 'engine' && actions[m.name]) actions[m.name](...(m.args || []));
        break;
    }
  };
}

/* ------------------------------------------------------------------ */
/* Actions: every button goes through dispatch() so it works from      */
/* either window                                                       */
/* ------------------------------------------------------------------ */

const SETTING_ANNOUNCE = {
  limitMin: (v) => `${CAREGIVER} changed the safety check time to ${v} minutes.`,
  graceMin: (v) => `${CAREGIVER} changed the automatic shutoff time to ${v} minutes.`,
  contactName: () => `${CAREGIVER} updated the emergency contact name.`,
  contactNumber: () => `${CAREGIVER} updated the emergency contact number.`,
  summaryDay: (v) => `${CAREGIVER} set the weekly summary for ${v}s.`,
  summaryTime: (v) => `${CAREGIVER} set the weekly summary time to ${fmtTime(v)}.`,
};

function resetKitchen() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  resetAppliances();
  state.timers = [];
  state.recipe = null;
  state.pending = null;
  state.messages = [];
  state.stats = { shutoffs: 0, unanswered: 0 };
  unread = 0;
  renderMessages();
  render();
  log('system', 'Kitchen reset.');
  say('The kitchen is reset. All appliances are currently off.');
}

const actions = {
  heard: (text, via) => heard(text, via),
  adjust: (id, dir) => {
    if (state.away) return log('system', "(Sheila is out of the kitchen, so she can't tap the screen)");
    adjustSetting(id, dir);
  },
  power: (id) => heard(powerPhrase(state.app[id]), 'touch'),
  allOff: () => { log('system', 'Manual cutoff switch pressed.'); allOff(); render(); },
  setSpeed: (v) => { state.speed = Number(v); log('system', `Demo speed set to ${state.speed}×.`); },
  setAway: (b) => {
    state.away = !!b;
    log('system', state.away ? 'Sheila walked away from the kitchen.' : 'Sheila is back in the kitchen.');
    updatePill();
  },
  setSetting: (name, value) => {
    if (!(name in state.settings)) return;
    state.settings[name] = ['limitMin', 'graceMin'].includes(name) ? Number(value) : value;
    if (name === 'limitMin') {
      for (const a of onList()) if (!a.warning) a.checkSince = state.simNow; // restart the clock with the new limit
    }
    log('system', `Caregiver changed setting: ${name} = ${value}`);
    say(`${USER}, just so you know: ${SETTING_ANNOUNCE[name](value)}`);
    render();
  },
  summary: () => sendWeeklySummary(),
  reset: () => resetKitchen(),
  note: (text) => log('system', text),
  toggleMic: () => {
    if (!rec && !initRec()) { log('system', 'Speech recognition is not available in this browser.'); return; }
    micWanted = !micWanted;
    if (micWanted) startRec(); else stopRec();
    updatePill();
  },
  toggleVoice: () => {
    hubVoiceOn = !hubVoiceOn;
    if (!hubVoiceOn && 'speechSynthesis' in window) speechSynthesis.cancel();
    updatePill();
  },
};

function dispatch(name, ...args) {
  if (role === 'engine') actions[name](...args);
  else if (chan) chan.postMessage({ type: 'cmd', name, args });
}

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */

function setTab(name) {
  activeTab = name;
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tabpane').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
  if (name === 'messages') unread = 0;
  render();
}

function on(sel, evt, fn) {
  const el = $(sel);
  if (el) el.addEventListener(evt, fn);
  return el;
}

function init() {
  buildAppliances();
  renderMessages();
  render();

  const chips = $('#chips');
  if (chips) chips.innerHTML = CHIPS.map((c) => `<button type="button" class="chip">${esc(c)}</button>`).join('');
  on('#chips', 'click', (e) => {
    const b = e.target.closest('.chip');
    if (b) dispatch('heard', b.textContent, 'voice');
  });

  on('#touchPanel', 'click', (e) => {
    const b = e.target.closest('[data-say]');
    if (b) dispatch('heard', b.dataset.say, 'touch');
  });

  on('#appliances', 'click', (e) => {
    const adj = e.target.closest('[data-adjust]');
    if (adj) return dispatch('adjust', adj.dataset.id, Number(adj.dataset.adjust));
    const pw = e.target.closest('[data-power]');
    if (pw) dispatch('power', pw.dataset.power);
  });

  on('#cmdForm', 'submit', (e) => {
    e.preventDefault();
    const v = $('#cmdInput').value;
    $('#cmdInput').value = '';
    dispatch('heard', v, 'voice');
  });

  on('#startBtn', 'click', () => {
    $('#startOverlay').classList.add('hidden');
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ }
    if (PAGE === 'device') {
      // Take over the hub from the dashboard if it's open, otherwise start fresh.
      claiming = true;
      if (chan) chan.postMessage({ type: 'claim' });
      setTimeout(() => {
        if (!claiming) return;
        claiming = false;
        becomeEngine(null);
        startVoice(`Hello, ${USER}. SpeakEasy Kitchen is ready. All appliances are currently off.`);
      }, 500);
    } else {
      startVoice(`Hello, ${USER}. SpeakEasy Kitchen is ready. All appliances are currently off.`);
    }
  });

  on('#micBtn', 'click', () => dispatch('toggleMic'));
  on('#voiceBtn', 'click', () => dispatch('toggleVoice'));
  on('#allOffBtn', 'click', () => dispatch('allOff'));
  on('#deviceBtn', 'click', () => {
    window.open('device.html', 'speakeasy-device', 'popup,width=1180,height=820');
  });

  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  on('#callScreen', 'click', (e) => {
    const b = e.target.closest('[data-call]');
    if (!b) return;
    $('#callScreen').hidden = true;
    dispatch('note', b.dataset.call === 'accept' ? 'David answered the call.' : 'David declined the call.');
  });

  on('#settingsForm', 'change', (e) => dispatch('setSetting', e.target.name, e.target.value));
  on('#speedSel', 'change', (e) => dispatch('setSpeed', Number(e.target.value)));
  on('#awayToggle', 'change', (e) => dispatch('setAway', e.target.checked));
  on('#summaryBtn', 'click', () => dispatch('summary'));
  on('#resetBtn', 'click', () => dispatch('reset'));

  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { chosenVoice = null; pickVoice(); };

  // When the device screen closes, hand the hub back to the dashboard.
  window.addEventListener('pagehide', () => {
    if (PAGE === 'device' && role === 'engine' && chan) {
      chan.postMessage({ type: 'release', state: snapshot() });
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    }
  });

  // Decide this window's role.
  if (PAGE === 'device') {
    role = 'mirror'; // shows whatever is running until Sheila taps Start
  } else if (chan) {
    role = 'mirror';
    chan.postMessage({ type: 'ping-engine' });
    setTimeout(() => {
      if (sawEngine) becomeMirror();
      else { role = 'engine'; lastReal = Date.now(); }
      updatePill();
    }, 350);
  }

  setInterval(tick, 200);
  setInterval(render, 1000);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined' && document.getElementById) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}

if (typeof module !== 'undefined') {
  module.exports = { state, normalize, parseDuration, timerName, findAppliance, parseSetting, findRecipe,
    handleUtterance, tick, wordsToNumbers };
}
