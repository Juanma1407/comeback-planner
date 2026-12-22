{
const M = Music, $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dayOf = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const back = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const num = (v, d, a, b) => { v = Number(v); return Number.isFinite(v) && v > 0 ? M.clamp(Math.round(v), a, b) : d; };
let msgT; const say = t => { $('#msg').textContent = t; clearTimeout(msgT); msgT = setTimeout(() => $('#msg').textContent = '', 5200); };

/* ---------- storage: private rows in the artifact database, this browser as fallback ---------- */
const local = { get(k, d) { try { return JSON.parse(localStorage.getItem('sixstring-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sixstring-' + k, JSON.stringify(v)); } catch {} } };
const data = { songs: {}, sessions: {}, takes: {}, prefs: {} };
let store = 'loading', col = null;
const chain = {};
function put(kind, id, obj) {
  data[kind][id] = obj;
  if (store === 'db') {
    const key = kind + id;
    chain[key] = (chain[key] || Promise.resolve()).then(() => obj ? col(kind).doc(id).set(obj) : col(kind).doc(id).delete()).catch(() => say('That did not save. Check your connection, then try again.'));
  } else local.set(kind, data[kind]);
  if (!obj) { delete data[kind][id]; if (store !== 'db') local.set(kind, data[kind]); }
}
async function openStore() {
  let db = null, id = null;
  try {
    const use = n => Promise.race([window.claude?.use(n) ?? null, new Promise(r => setTimeout(r, 12000, null))]);
    const [d, u] = await Promise.all([use('db'), use('user')]);
    db = d; id = u && await u.id();
  } catch {}
  if (!db || !id) {
    store = 'local';
    for (const k in data) data[k] = { ...local.get(k, {}), ...data[k] };
    return render();
  }
  col = k => db.collection('data/users/' + id + '/lists/' + k);
  // Anything entered before the database answered is carried over.
  const early = { ...data, songs: { ...data.songs }, sessions: { ...data.sessions }, takes: { ...data.takes }, prefs: { ...data.prefs } };
  store = 'db';
  for (const k in data) {
    col(k).onSnapshot(s => { const o = {}; s.docs.forEach(d => o[d.id] = d.data()); data[k] = o; soft(); }, () => say('Saved data could not be loaded. Reopen the app to try again.'));
    for (const i in early[k]) put(k, i, early[k][i]);
  }
}
const songs = () => Object.values(data.songs).sort((a, b) => (b.created || 0) - (a.created || 0));
const prefs = () => ({ goal: 20, a4: 440, tuning: 'Standard', ...(data.prefs.main || {}) });
const setPref = o => put('prefs', 'main', { ...prefs(), ...o });

/* ---------- interface state, kept through reloads (allowing the microphone reloads the page) ---------- */
const ui = { view: 'practice', song: '', found: null, q: '', level: 'standard', shape: {}, rec: { song: '', sec: 'all', loops: 2, bpm: 0, click: false }, timer: null, edit: false, ...local.get('ui', {}) };
const keep = () => local.set('ui', ui);
const f = id => ui.fields?.[id] ?? '';
document.addEventListener('input', e => { if (e.target.dataset.keep !== undefined) { (ui.fields ||= {})[e.target.id] = e.target.value; keep(); } });

/* ---------- sound ---------- */
let ac;
const audio = () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; };
const plucks = {};
function play(midi, when = 0, vol = .5, a4 = 440) {
  const c = audio(), key = midi + ':' + a4;
  if (!plucks[key]) { const x = M.pluck(M.hz(midi, a4), c.sampleRate, 2.6, .9), b = c.createBuffer(1, x.length, c.sampleRate); b.getChannelData(0).set(x); plucks[key] = b; }
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = plucks[key]; g.gain.value = vol; s.connect(g).connect(c.destination); s.start(c.currentTime + when);
}
const strum = fr => M.midis(fr).filter(m => m !== null).forEach((m, i) => play(m, i * .035, .28));
function click(at, hi) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hi ? 1500 : 1000; g.gain.setValueAtTime(.35, at); g.gain.exponentialRampToValueAtTime(.001, at + .06); o.connect(g).connect(ac.destination); o.start(at); o.stop(at + .07); }

const NO_MIC = 'The microphone is not available here. If you just allowed it, press the button once more. The Claude phone app does not pass the microphone through, so on a phone open this page in Safari or Chrome.';
async function openMic() {
  audio();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error(NO_MIC);
  try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { throw new Error(e.name === 'NotFoundError' ? 'No microphone was found on this device.' : NO_MIC); }
}

/* ---------- chord drawings ---------- */
function chordSVG(fr, name, names = false) {
  const down = fr.filter(x => x > 0), hi = Math.max(...down, 0), lo = Math.min(...down, 99), base = hi <= 4 ? 1 : lo, g = M.fingers(fr), rows = Math.max(4, hi - base + 1);
  const X = s => 28 + s * 18.4, H = 27, Y = r => 30 + r * H, B = Y(rows);
  let o = `<svg viewBox="0 0 148 ${B + (names ? 24 : 8)}" role="img" aria-label="${esc(name)}: ${fr.map(x => x < 0 ? 'mute' : x || 'open').join(', ')}, low E string first"><rect x="20" y="30" width="108" height="${B - 30}" rx="2" fill="url(#g-eb)"/>`;
  for (let r = 1; r <= rows; r++) o += `<rect x="20" y="${Y(r) - 1.2}" width="108" height="2.4" fill="url(#g-ni)"/>`;
  o += base === 1 ? `<rect x="19" y="25" width="110" height="6" rx="1.5" fill="url(#g-pe)"/>` : `<text x="9" y="${Y(.5) + 5}" font-size="14" font-weight="600" text-anchor="middle" fill="#f4ede2">${base}</text>`;
  for (let s = 0; s < 6; s++) o += `<rect x="${X(s) - (2.6 - s * .3) / 2}" y="28" width="${2.6 - s * .3}" height="${B - 27}" fill="${s < 4 ? '#c98d56' : '#d8d6d2'}"${fr[s] < 0 ? ' opacity=".35"' : ''}/>`;
  if (g.barre) o += `<rect x="${X(g.from) - 8.5}" y="${Y(g.barre - base + .5) - 8.5}" width="${(g.to - g.from) * 18.4 + 17}" height="17" rx="8.5" fill="url(#g-pe)"/>`;
  fr.forEach((x, s) => { o += x > 0 ? (g.barre === x ? '' : `<circle cx="${X(s)}" cy="${Y(x - base + .5) + 1.5}" r="8.6" fill="#0008"/><circle cx="${X(s)}" cy="${Y(x - base + .5)}" r="8.5" fill="url(#g-pe)"/>`) : x ? `<path d="M${X(s) - 4} 9l8 8m0-8l-8 8" stroke="#8d837b" stroke-width="1.8" stroke-linecap="round"/>` : `<circle cx="${X(s)}" cy="13" r="4.4" fill="none" stroke="#74d9c3" stroke-width="1.8"/>`; });
  if (names) [...'EADGBE'].forEach((n, s) => o += `<text x="${X(s)}" y="${B + 18}" font-size="13" text-anchor="middle" fill="#aaa097">${n}</text>`);
  return o + '</svg>';
}
const ringy = (n, px, w = 9, label = n) => { const C = 2 * Math.PI * (50 - w / 2); return `<div class="ringy" style="width:${px}px;height:${px}px;font-size:${px * .36}px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${50 - w / 2}" fill="none" stroke="#ffffff1c" stroke-width="${w}"/><circle cx="50" cy="50" r="${50 - w / 2}" fill="none" stroke="url(#abp)" stroke-width="${w}" stroke-dasharray="${C * Math.min(100, n) / 100} ${C}"/></svg><span>${label}</span></div>`; };
function shapeCard(n) {
  const all = M.shapes(n), i = (ui.shape[n] || 0) % (all.length || 1);
  return all.length ? `<button class="shape" data-act="chord" data-n="${esc(n)}"><h3>${esc(n)}</h3>${chordSVG(all[i], n)}</button>` : '';
}
const NTH = ['6th (thickest)', '5th', '4th', '3rd', '2nd', '1st (thinnest)'];
function howTo(fr) {
  const g = M.fingers(fr), o = [], name = list => list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0], pick = f => fr.map((x, s) => f(x) ? NTH[s] : 0).filter(Boolean);
  if (g.barre) o.push(`Lay one finger flat across fret ${g.barre}, from the ${NTH[g.from]} string to the ${NTH[g.to]}.`);
  fr.forEach((x, s) => { if (x > 0 && x !== g.barre) o.push(`Press the ${NTH[s]} string at fret ${x}.`); });
  const open = pick(x => x === 0), mute = pick(x => x < 0);
  if (open.length) o.push(`Let the ${name(open)} string${open.length > 1 ? 's' : ''} ring open, with no finger on ${open.length > 1 ? 'them' : 'it'}.`);
  if (mute.length) o.push(`Don’t play the ${name(mute)} string${mute.length > 1 ? 's' : ''}.`);
  return o;
}
function openChord(n) {
  const all = M.shapes(n), d = $('#sheet'); if (!all.length) return say('I don’t have a shape for ' + n + '.');
  const i = (ui.shape[n] || 0) % all.length;
  d.innerHTML = `<div class="head"><h2 id="sheet-t">${esc(n)}</h2><button class="alt" data-act="chord-close">Close</button></div><div class="sheet"><div>${chordSVG(all[i], n, true)}</div><div class="gap"><ol>${howTo(all[i]).map(x => `<li>${x}</li>`).join('')}</ol><p class="soft">In the picture, the left line is your thickest string and the top is the headstock end. Pearl dots are where your fingers go.</p><div class="act"><button data-act="hear" data-n="${esc(n)}">Hear it</button>${all.length > 1 ? `<button class="alt" data-act="chord-next" data-n="${esc(n)}">Another way (${i + 1} of ${all.length})</button>` : ''}</div></div></div>`;
  if (!d.open) { d.showModal ? d.showModal() : d.setAttribute('open', ''); }
}

/* ---------- songs ---------- */
const chordsOf = (s, sec, level = s.level || 'standard') => (sec[level]?.length ? sec[level] : sec.standard?.length ? sec.standard : sec.easy || []).map(c => M.transpose(c, s.shift || 0));
const allChords = (s, sec = 'all') => s.sections.filter((_, i) => sec === 'all' || i === +sec).flatMap(x => chordsOf(s, x));
const clean = list => (Array.isArray(list) ? list : String(list || '').split(/[\s|,]+/)).map(c => M.parse(c)?.name).filter(Boolean).slice(0, 64);
const best = id => Math.max(0, ...Object.values(data.takes).filter(t => t.song === id).map(t => t.score));
const STATUS = ['Learning', 'Polishing', 'Got it'];

/* ---------- playing styles: strummed, picked, or a solo that carries the tune ---------- */
const F = Finger;
const PLAY = [['strum', 'Strum the chords'], ['pick', 'Pick the strings one at a time'], ['solo', 'Play the singing part too (fingerstyle)']];
const CHORDS = [['easy', 'Easy: beginner chords'], ['standard', 'Original: same as the record'], ['rich', 'Fancy: richer chords']];
const MODES = [['tune', 'Step 1: just the tune'], ['bass', 'Step 2: tune and bass'], ['full', 'Step 3: everything together']];
const KEYS = [['home', 'Original key'], ['easy', 'Easiest key on guitar']];
const drop = (id, label, list, act, on, help = '') => `<label class="drop">${label}<select id="${id}" data-pick="${act}">${list.map(([k, n]) => `<option value="${esc(k)}" ${k === on ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>${help ? `<span class="soft">${help}</span>` : ''}</label>`;
const fold = (id, title, body) => `<details id="${id}" ${ui.open?.[id] ? 'open' : ''}><summary>${title}</summary>${body}</details>`;
const tubeLink = s => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${s.title} ${s.artist || ''} fingerstyle guitar lesson`);
function readTune(m, s) { return F.shiftBy(F.read(m.text, m.meter, s ? s.sections.flatMap(x => chordsOf({ ...s, shift: 0 }, x, 'standard')) : [], s?.beats), m.k || 0); }
function tuneSong(t, k = F.fit(F.read(t.m, t.meter), t.home || 0)) {
  const g = F.shiftBy(F.read(t.m, t.meter), k), names = g.bars.filter((b, i) => i || b.len === t.meter).map(b => [...g.chords].reverse().find(c => c.t <= b.t + .01)?.name).filter(Boolean);
  return { title: t.title, artist: t.by, key: M.transpose(t.key, k), capo: 0, bpm: t.bpm, beats: t.meter, strum: '', tip: '', confidence: '', sections: [{ name: 'Song', easy: names, standard: names, rich: names }], sources: [], level: 'standard', shift: 0, play: 'solo', mode: 'full', tune: t.id, melody: { text: t.m, meter: t.meter, k, src: 'book' } };
}
let tabNow = null;
function tabOf(s) {
  if (s.play === 'pick') return F.pick(allChords(s, s.sections[ui.part] ? ui.part : 'all'), s.beats, s.pat === 'orig' && s.orig?.pattern.length ? s.orig.pattern : s.pat || 'roll');
  if (s.play === 'solo' && s.melody) return F.arrange(readTune(s.melody, s), s.mode || 'full');
  return null;
}
function tabView(a) {
  const Y = s => 28 + (5 - s) * 16;
  return `<div class="tab" id="tab">${a.bars.map((b, k) => {
    const X = t => 24 + (t - b.t) / b.len * 268, mine = a.notes.map((n, i) => [n, i]).filter(([n]) => n.t >= b.t - .001 && n.t < b.t + b.len - .001), at = {};
    mine.forEach(([n]) => (at[n.t] ||= []).push(F.hand(n)));
    return `<div class="bar" data-bar="${k}" title="Play from here"><svg viewBox="0 0 300 140" role="img" aria-label="Bar ${k + 1}: ${mine.map(([n]) => `string ${6 - n.s} fret ${n.f}`).join(', ')}">${[0, 1, 2, 3, 4, 5].map(s => `<path d="M6 ${Y(s)}H294" stroke="${s < 4 ? '#8a5f3a' : '#8f8b86'}" stroke-width="${1.7 - s * .16}"/>`).join('')}<path d="M6 28V108M294 28V108" stroke="#8d837b" stroke-width="1.5"/>${a.chords.filter(c => c.t >= b.t - .001 && c.t < b.t + b.len - .001).map(c => `<text x="${X(c.t) - 7}" y="15" font-size="15" font-family="Marcellus,Georgia,serif" fill="#74d9c3">${esc(c.name)}</text><rect class="ch" data-act="chord" data-n="${esc(c.name)}" x="${X(c.t) - 14}" y="-4" width="${22 + c.name.length * 9}" height="25" fill="transparent"/>`).join('')}${mine.map(([n, i]) => `<g class="nt ${n.v}" data-n="${i}"><circle cx="${X(n.t)}" cy="${Y(n.s)}" r="9"/><text x="${X(n.t)}" y="${Y(n.s) + 5}">${n.f}</text></g>`).join('')}${Object.entries(at).map(([t, h]) => `<text x="${X(+t)}" y="131" font-size="13" text-anchor="middle" fill="#aaa097">${[...new Set(h)].join('')}</text>`).join('')}</svg></div>`;
  }).join('')}</div>`;
}
const speedText = p => `Speed: ${p}%${p < 60 ? ', nice and slow' : p < 100 ? ', slower than the song' : p === 100 ? ', same as the song' : ', faster than the song'}`;
function player(s) {
  const p = ui.speed || 70;
  return `<div class="play"><button data-act="tab-play" id="tab-b">${tp ? 'Stop' : 'Listen'}</button><label><span id="sp-v">${speedText(p)}</span><input id="speed" type="range" min="30" max="120" step="5" value="${p}"></label><label class="row"><input type="checkbox" id="tab-loop" ${ui.loop ? 'checked' : ''}>Repeat</label></div>`;
}
const reading = solo => fold('read', 'How do I read this?', `<ul class="plain"><li>The six lines are your strings. The <b>top line is the thinnest</b> string.</li><li>The number is the <b>fret to press</b>. 0 means play it open.</li><li>Read left to right. Numbers stacked on top of each other are played together.</li><li>The letters below are your plucking hand: <b>p</b> thumb, <b>i</b> index, <b>m</b> middle, <b>a</b> ring.</li>${solo ? '<li><b>Pearl</b> numbers are the tune, so play them loudest. <b class="t">Orange</b> is the bass, for your thumb. Plain ones stay quiet.</li>' : '<li><b class="t">Orange</b> numbers are for your thumb.</li>'}<li>Tap a bar to start from there, or tap a chord name to see how to hold it.</li></ul>`);
function styleBody(s) {
  if (s.play === 'pick') { tabNow = tabOf(s); return `${player(s)}${reading(false)}${tabNow.notes.length ? tabView(tabNow) : '<p>I could not find shapes for these chords.</p>'}`; }
  const own = fold('own', s.melody?.src === 'you' ? 'Edit my notes' : 'I have the notes: let me type them in', `<form class="gap" data-form="own-tune"><label>Notes<textarea id="own-t" data-keep rows="4" maxlength="6000" placeholder="6-0 6-3 5-0:2 | 6-0 6-3 5-1">${esc(f('own-t') || (s.melody?.src === 'you' ? s.melody.text : ''))}</textarea></label><ul class="plain"><li><b>6-3</b> means 6th string, 3rd fret.</li><li><b>6-3:2</b> means hold it for 2 beats. With nothing after it, a note lasts 1 beat.</li><li><b>r</b> is a rest, <b>|</b> starts a new bar, and <b>{G}</b> puts a G chord underneath.</li><li>You can also use note names, such as <b>E4</b>.</li></ul><div class="act"><label style="width:150px">Beats in a bar<select id="own-m">${[4, 3, 2, 6].map(n => `<option ${n === (s.melody?.meter || s.beats) ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button style="align-self:end">Make my tab</button></div></form>`);
  const less = `<p>${(s.lessons || []).filter(x => /^https:\/\//.test(x.url)).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || 'Lesson')}</a><br>`).join('')}<a href="${esc(tubeLink(s))}" target="_blank" rel="noopener">Watch a lesson for this song on YouTube</a></p>`;
  if (!s.melody) return `<div class="gap">${s.noTune ? `<p>${esc(s.noTune)}</p><div><button data-act="style" data-k="pick">Pick the chords instead</button></div>` : `<p>First I need to find the tune. This works for old and traditional songs. Newer songs are in copyright, so for those I’ll find you a lesson instead.</p><div><button data-act="seek" ${busy === 'seek' ? 'disabled' : ''}>${busy === 'seek' ? 'Looking for the tune…' : 'Find the tune'}</button></div>`}${less}${own}</div>`;
  tabNow = tabOf(s);
  return `${player(s)}${reading(true)}${tabView(tabNow)}${s.melody.src === 'claude' ? '<p class="soft">Claude wrote this tune from memory and the web, so check it by ear.</p>' : ''}${less}${s.melody.src === 'book' ? '' : own}`;
}

/* tab playback */
let tp = null;
function stopTab() { if (!tp) return; const t = tp; tp = null; clearInterval(t.timer); cancelAnimationFrame(t.raf); t.live.forEach(([g, n]) => { try { g.gain.cancelScheduledValues(0); g.gain.setTargetAtTime(0, ac.currentTime, .03); n.stop(ac.currentTime + .2); } catch {} }); document.querySelectorAll('.nt.hit,.bar.here').forEach(e => e.classList.remove('hit', 'here')); const b = $('#tab-b'); if (b) b.textContent = 'Listen'; }
function playTab(from = 0) {
  stopTab(); const s = current(), a = tabNow; if (!s || !a?.notes.length) return; const c = audio();
  const spb = () => 60 / (s.bpm * (ui.speed || 70) / 100), me = tp = { live: [], strings: {}, i: a.notes.findIndex(n => n.t >= from - .001), beat: from, at: c.currentTime + .15, spb: spb(), marks: [], bar: -1 };
  const low = /whole[- ]step|full[- ]step|D standard/i.test(s.orig?.tuning) ? -2 : /half[- ]step|E ?(b|flat|♭)/i.test(s.orig?.tuning) ? -1 : 0, cap = s.play === 'pick' ? (s.capo || 0) + low : 0;
  const feed = () => {
    if (tp !== me) return; const sp = spb();
    if (sp !== me.spb) { const now = me.beat + (c.currentTime - me.at) / me.spb; me.beat = now; me.at = c.currentTime; me.spb = sp; }
    for (;;) {
      if (me.i >= a.notes.length) { const end = me.at + (a.len - me.beat) * me.spb; if (c.currentTime < end - .25) return; if (ui.loop) { me.beat = 0; me.at = end; me.i = 0; me.marks = me.marks.filter(m => m.w > c.currentTime - 1); continue; } if (c.currentTime > end) stopTab(); return; }
      const n = a.notes[me.i], when = me.at + (n.t - me.beat) * me.spb; if (when > c.currentTime + .25) return;
      const w = Math.max(when, c.currentTime), midi = M.OPEN[n.s] + n.f + cap, key = midi + ':440';
      if (!plucks[key]) { const x = M.pluck(M.hz(midi), c.sampleRate, 2.6, .9), b = c.createBuffer(1, x.length, c.sampleRate); b.getChannelData(0).set(x); plucks[key] = b; }
      const o = c.createBufferSource(), g = c.createGain(); o.buffer = plucks[key]; g.gain.setValueAtTime(n.v === 'm' ? .62 : n.v === 'b' ? .42 : .22, w); o.connect(g).connect(c.destination); o.start(w);
      const old = me.strings[n.s]; if (old) old.gain.setTargetAtTime(0, w, .012); me.strings[n.s] = g; me.live.push([g, o]); if (me.live.length > 40) me.live.shift();
      me.marks.push({ w, i: me.i, t: n.t }); me.i++;
    }
  };
  feed(); me.timer = setInterval(feed, 60); const b = $('#tab-b'); if (b) b.textContent = 'Stop';
  const show = () => {
    if (tp !== me) return; let due = null; while (me.marks.length && me.marks[0].w <= c.currentTime) { const m = me.marks.shift(); if (!due || m.t !== due.t) due = { t: m.t, ids: [] }; due.ids.push(m.i); }
    if (due) {
      document.querySelectorAll('.nt.hit').forEach(e => e.classList.remove('hit')); due.ids.forEach(i => $(`.nt[data-n="${i}"]`)?.classList.add('hit'));
      const k = a.bars.findIndex(x => due.t < x.t + x.len - .001);
      if (k !== me.bar) { me.bar = k; $('.bar.here')?.classList.remove('here'); const e = $(`.bar[data-bar="${k}"]`); if (e) { e.classList.add('here'); const q = e.getBoundingClientRect(); if (q.bottom > innerHeight - 110 || q.top < 90) e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } }
    }
    me.raf = requestAnimationFrame(show);
  };
  show();
}
async function seekTune() {
  const s = current(), hit = F.lookup(s.title);
  if (hit) { const t = tuneSong(hit); patchSong({ melody: t.melody, bpm: t.bpm, beats: t.beats, sections: t.sections, key: t.key, capo: 0, shift: 0 }); return render(); }
  const where = ui.song; busy = 'seek'; render(); let out = {};
  try {
    const q = await claudeAsk(); if (!q) throw { code: 'none' };
    let web = false; try { web = (await q.limits()).webSearch; } catch {}
    const a = await q.json(`Song: ${JSON.stringify(s.title)} by ${JSON.stringify(s.artist || 'unknown')}. Key ${s.key || 'unknown'}, ${s.beats} beats per chord.
A guitarist wants a fingerstyle solo that carries the sung melody. First decide whether the MUSIC is in the public domain (traditional, or published before 1930). If it is not clearly public domain, do not write any of its melody: leave "melody" empty.
If it is public domain, write the main tune, one full verse and chorus, up to 40 bars, no lyrics. Write it in its original or standard published key. Format: bars split by |, notes as name, octave and length in beats, chords in braces where they change. Example: {G} G4:1.5 A4:.5 B4 | {C} C5:3. A rest is r:1. Every bar must add up to "meter" beats, except a pick-up first bar and the last bar. The shortest length is .25.
Also list up to 3 real web pages or videos that teach it as fingerstyle guitar. Only list pages you actually found; never invent a link.
Reply with JSON only: {"rights":"public_domain|in_copyright|unsure","meter":4,"bpm":90,"key":"G","melody":"","lessons":[{"title":"","url":"https://"}]}`, web ? { webSearch: true } : {});
    out.lessons = (Array.isArray(a?.lessons) ? a.lessons : []).slice(0, 3).map(x => ({ title: String(x?.title || '').slice(0, 90), url: String(x?.url || '') }));
    const text = String(a?.melody || '').slice(0, 6000), meter = num(a?.meter, s.beats, 2, 6);
    if (a?.rights === 'public_domain' && text) {
      const g = F.read(text, meter, allChords(s), s.beats);
      if (g.notes.length >= 8 && g.odd <= g.bars.length * .15 && g.bad.length < 4) Object.assign(out, { melody: { text, meter, k: F.fit(g, 0), src: 'claude' }, mode: s.mode || 'full', bpm: num(a.bpm, s.bpm, 40, 220) });
      else out.noTune = 'The tune came back muddled, so I have not used it. You can try again from a fresh search, or write it in below.';
    } else out.noTune = 'This one is still in copyright, or I can’t be sure it isn’t, so I can’t write its tune out note for note. Its chords fingerpicked will still sound lovely, and these lessons show the tune. As you learn it, write the notes in below and I’ll add the bass and the chords around it.';
  } catch (e) { busy = ''; say(e?.code === 'none' ? 'Finding a tune needs Claude, which is not available in this window.' : why(e)); return render(); }
  busy = ''; if (ui.song === where) patchSong(out); render();
}
const bookView = () => `<div class="pg gap"><div><h2>Ready to play now</h2><p class="soft" style="margin-top:8px">Christmas songs and classics, with the singing part worked out on guitar. Start with one marked Gentle.</p></div><div class="lib">${[...F.TUNES].sort((a, b) => (b.xmas || 0) - (a.xmas || 0)).map(t => `<button data-act="tune-open" data-id="${t.id}">${esc(t.title)}<small>${t.level}${t.xmas ? ', Christmas' : ''}</small></button>`).join('')}</div></div>`;

const arrows = t => /^[DUdu\s,.|xX-]+$/.test(t) ? `<span class="arr" aria-label="${esc(t)}">${[...t.toUpperCase()].map(c => c === 'D' ? '↓' : c === 'U' ? '↑' : c === 'X' ? '×' : ' ').join('')}</span> <span class="soft">↓ strum down, ↑ strum up</span>` : esc(t);
function songView(s, saved) {
  tabNow = null;
  const names = [...new Set(allChords(s))], style = s.play || 'strum', lvl = s.level || 'standard', own = s.orig?.pattern.length, links = (s.sources || []).filter(x => /^https?:\/\//.test(x.url));
  const patId = s.pat === 'orig' && own ? 'orig' : (F.PATTERNS.find(p => p.id === s.pat) || F.PATTERNS[1]).id, P = F.PATTERNS.find(p => p.id === patId);
  const T = s.tune && F.TUNES.find(t => t.id === s.tune), inKey = !M.mod((s.melody?.k || 0) - (T?.home || 0), 12), ready = [];
  ready.push(s.capo ? `Put your <b>capo on fret ${s.capo}</b>.` : 'No capo needed.');
  if (s.orig && s.orig.tuning !== 'Standard') ready.push(`Tune your guitar to <b>${esc(s.orig.tuning)}</b>.`);
  if (s.orig?.how) ready.push(esc(s.orig.how));
  const more = [];
  if (style === 'pick' && s.sections.length > 1) more.push(`<label class="drop">Which part of the song?<select id="part"><option value="all">The whole song</option>${s.sections.map((x, i) => `<option value="${i}" ${String(ui.part) === String(i) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
  if (style === 'solo' && s.melody && s.melody.src !== 'you') more.push(drop('d-key', 'Which key?', KEYS, 'keyset', inKey ? 'home' : 'easy', 'The easiest key has the simplest finger positions.'));
  if (style !== 'solo' || s.melody) more.push(`<div><p style="font-weight:600">Move the whole song up or down</p><p class="soft">Only if it is too high or low to sing${s.key ? '. It is in ' + esc(s.tune ? s.key : M.transpose(s.key, s.shift || 0)) + ' now' : ''}.</p><div class="act" style="margin-top:10px"><button class="alt" data-act="shift" data-by="-1">Lower</button><button class="alt" data-act="shift" data-by="1">Higher</button></div></div>`);
  if (!s.tune && style !== 'solo') more.push(`<form class="find" data-form="ask"><label>Ask for a change<input id="ask" data-keep maxlength="160" placeholder="No barre chords, please" value="${esc(f('ask'))}"></label><button>Change it</button></form>`);
  return `<div class="pg gap" id="song-view"><div><button class="bare backb" data-act="close-song">${ui.results ? '← Back to results' : '← Back'}</button><div class="head"><div><h2>${esc(s.title)}</h2><p class="soft">${esc(s.artist)}</p></div><div class="act">${saved ? `<button data-act="rate" data-id="${esc(s.id)}">Record me playing it</button><button class="alt" data-act="edit">Edit</button>` : `<button data-act="learn">Save to my songs</button>`}</div></div></div>
  ${ui.edit && saved ? editForm(s) : ''}
  <div class="drops">${drop('d-play', 'How do you want to play it?', PLAY, 'style', style)}
  ${style === 'solo' ? (s.melody ? drop('d-mode', 'How much of it?', MODES, 'mode', s.mode || 'full') : '') : s.tune ? '' : drop('d-level', 'Which chords?', CHORDS, 'level', lvl)}
  ${style === 'pick' ? drop('d-pat', 'Which picking pattern?', [...(own ? [['orig', 'Original: like the record']] : []), ...F.PATTERNS.map(p => [p.id, p.name + (p.id === 'slow' ? ' (start here)' : '')])], 'pat', patId, P ? esc(P.tip) + (s.orig && !own ? ' I don’t know this record’s exact picking.' : '') : 'As best Claude can tell. Check it against the record.') : ''}</div>
  <p class="ready"><b>Before you start:</b> ${ready.join(' ')}</p>
  ${style === 'solo' ? '' : `<div><h3>Chords you need</h3><p class="soft">Tap any chord to see where your fingers go.</p><div class="shapes">${names.map(shapeCard).join('')}</div></div>`}
  ${style === 'strum' ? `${s.strum ? `<div><h3>How to strum</h3><p>${arrows(s.strum)}</p></div>` : ''}${s.sections.map(x => `<div><h3>${esc(x.name)}</h3><div class="bars">${chordsOf(s, x).map(c => `<button data-act="chord" data-n="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>`).join('')}<p class="soft">Play the boxes left to right. Count to ${s.beats} on each one, then move to the next.</p>` : styleBody(s)}
  ${s.tip ? `<p><b>Tip:</b> ${esc(s.tip)}</p>` : ''}
  ${more.length ? fold('more', 'More options', `<div class="gap">${more.join('')}</div>`) : ''}
  ${s.confidence ? `<p class="soft">${s.confidence === 'high' ? 'Claude is fairly confident in these chords.' : s.confidence === 'medium' ? 'Claude is only partly sure of these chords.' : 'Claude is guessing on this one.'} If something sounds wrong, trust your ear.${links.length ? ' From: ' + links.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || 'link')}</a>`).join(', ') : ''}</p>` : ''}</div>`;
}
const editForm = s => `<form class="gap" data-form="save-song"><div class="fields"><label>Title<input name="title" id="e-title" required value="${esc(s.title)}"></label><label>Artist<input name="artist" id="e-artist" value="${esc(s.artist)}"></label><label>Tempo (bpm)<input name="bpm" id="e-bpm" inputmode="numeric" value="${s.bpm}"></label><label>Beats per chord<input name="beats" id="e-beats" inputmode="numeric" value="${s.beats}"></label><label>Capo fret (0 = none)<input name="capo" id="e-capo" inputmode="numeric" value="${s.capo || 0}"></label></div>
  ${s.sections.map((x, i) => `<label>${esc(x.name)} chords<input name="s${i}" id="e-s${i}" value="${esc(chordsOf({ ...s, shift: 0 }, x).join(' '))}"></label>`).join('')}
  <label>My notes<textarea name="notes" id="e-notes">${esc(s.notes)}</textarea></label><div class="act"><button>Save changes</button><button type="button" class="bare" data-act="drop-song" data-id="${esc(s.id)}">Remove this song</button></div></form>`;
const current = () => ui.song === '*' ? ui.found : data.songs[ui.song];
function patchSong(o) { const s = current(); if (!s) return; if (ui.song === '*') { ui.found = { ...s, ...o }; keep(); } else put('songs', s.id, { ...s, ...o }); }

let busy = '', sampler;
const HAND = typeof Handoff === 'undefined' ? null : Handoff; // set only in the stand-alone app
const claudeAsk = async () => sampler ||= HAND ? HAND.sampler : await Promise.race([window.claude?.use('sample') ?? null, new Promise(r => setTimeout(r, 15000, null))]).catch(() => null);
const why = e => ({ closed: 'Closed. Nothing was changed.', rate_limited: 'Claude is busy or your limit is reached. Try again in a little while.', not_granted: 'Claude needs your permission to answer. Press it again and allow it.' })[e?.code] || 'That did not come through. Please try once more.';
const RULES = `Reply with JSON only:
{"found":true,"title":"","artist":"","key":"G","capo":0,"bpm":90,"beats":4,"strum":"D DU UDU, one line","tip":"one practical sentence","confidence":"high|medium|low","original":{"style":"strum|pick","tuning":"Standard","pattern":["R 1","3","2","3","A 1","3","2","3"],"how":""},"sections":[{"name":"Verse","easy":["G"],"standard":["G"],"rich":["Gadd9"]}],"sources":[{"title":"","url":"https://"}]}
"beats" is how many beats every array entry lasts (use 2 if chords change mid-bar, and repeat a chord that is held longer). Give each different section once (intro, verse, pre-chorus, chorus, bridge), 4 to 16 entries, and all three arrays the same length.
The player wants to sound like the original recording, so key, capo, tempo, strum and standard must follow the original studio version, never a simplified or transposed one.
"original" is how the main guitar part is played on the record. style: strum or pick. tuning: such as Standard, Half step down, Drop D. pattern: only if it is picked and you know it, the plucking hand's repeating pattern in half-beats (4 to 16 entries): R is the chord's bass note, A the alternate bass string, 1 to 6 string numbers, a space joins strings plucked together, an empty string is a rest. Leave pattern as [] if you are not reasonably sure. how: one plain sentence on what gives the original its sound.
standard = the chords as recorded, as played with the capo. easy = beginner open shapes, avoiding barre chords. rich = tasteful colour chords (7ths, 9ths, sus, slash) that still fit the melody.
Chord names must be a root, a plain quality and an optional slash bass: G, F#m7, Cadd9, Bm7b5, D/F#. Never include lyrics. If the song mainly uses single-note riffs, give the underlying harmony and say so in "tip". Mark confidence low if you are unsure; never invent sources.
If you cannot identify the song reply {"found":false,"message":"short reason"}.`;
function tidy(r) {
  const sections = (Array.isArray(r.sections) ? r.sections : []).slice(0, 8).map(x => ({ name: String(x.name || 'Section').slice(0, 40), easy: clean(x.easy), standard: clean(x.standard), rich: clean(x.rich) })).filter(x => x.standard.length || x.easy.length);
  if (!sections.length) return null;
  const o = r.original || {}, pt = (Array.isArray(o.pattern) ? o.pattern : []).map(x => String(x ?? '').trim());
  const orig = { style: o.style === 'pick' ? 'pick' : 'strum', tuning: String(o.tuning || 'Standard').slice(0, 40), how: String(o.how || '').slice(0, 300), pattern: pt.length >= 4 && pt.length <= 16 && pt.some(Boolean) && pt.every(x => /^([RA1-6]( [RA1-6]){0,3})?$/.test(x)) ? pt : [] };
  return { orig, title: String(r.title || 'Untitled').slice(0, 120), artist: String(r.artist || '').slice(0, 120), key: String(r.key || '').slice(0, 12), capo: num(r.capo, 0, 0, 11), bpm: num(r.bpm, 90, 40, 220), beats: num(r.beats, 4, 1, 8), strum: String(r.strum || '').slice(0, 200), tip: String(r.tip || '').slice(0, 300), confidence: ['high', 'medium', 'low'].includes(r.confidence) ? r.confidence : 'low', sections, sources: (Array.isArray(r.sources) ? r.sources : []).slice(0, 4).map(x => ({ title: String(x?.title || '').slice(0, 80), url: String(x?.url || '') })), level: 'standard', shift: 0 };
}
async function askSong(prompt, search) {
  const s = await claudeAsk();
  if (!s) throw { code: 'none' };
  let web = false; try { web = search && (await s.limits()).webSearch; } catch {}
  return s.json(prompt + '\n' + RULES, web ? { webSearch: true } : {});
}
let job = 0;
const wants = q => /finger\s?style|solo|melody|riff/i.test(q) ? 'solo' : /finger\s?pick|pick(ed|ing)|arpeggio/i.test(q) ? 'pick' : '';
async function searchSongs(q) {
  const me = ++job, low = q.toLowerCase(), hit = F.lookup(q), book = F.TUNES.filter(t => t === hit || (low.length > 3 && t.title.toLowerCase().includes(low)));
  Object.assign(ui, { q, song: '', found: null, edit: false, results: { q, want: wants(q), book: book.map(t => t.id), items: [], more: [], artist: '' } }); busy = HAND ? '' : 'find'; keep(); render(); if (HAND) return;
  let note = '';
  try {
    const s = await claudeAsk(); if (!s) throw { code: 'none' };
    let web = false; try { web = (await s.limits()).webSearch; } catch {}
    const a = await s.json(`A guitarist typed this into a song search box: ${JSON.stringify(q)}. It may be a title, an artist, a line they remember, or misspelt. Ignore words such as fingerstyle, chords or tab.
List the real songs they could mean, most likely first, up to 6. Include different songs with the same title by different artists, and well-known covers that sound different. If they typed only an artist, list that artist's best-known songs to play on guitar.
Then take the artist of the first match and list up to 5 other songs by them that are good on guitar.
Only list songs you are confident exist. No lyrics. "about" is at most 8 words that help tell it apart, such as "2017 acoustic ballad".
Reply with JSON only: {"matches":[{"title":"","artist":"","year":"","about":""}],"artist":"","more":[{"title":"","artist":"","year":"","about":""}]}`, web ? { webSearch: true } : {});
    if (me !== job) return;
    const seen = new Set(), list = x => (Array.isArray(x) ? x : []).map(o => ({ title: String(o?.title || '').slice(0, 120), artist: String(o?.artist || '').slice(0, 120), year: String(o?.year || '').slice(0, 8), about: String(o?.about || '').slice(0, 90) })).filter(o => { const k = (o.title + '|' + o.artist).toLowerCase(); return o.title && !seen.has(k) && seen.add(k); });
    ui.results.items = list(a?.matches).slice(0, 6); ui.results.more = list(a?.more).slice(0, 5); ui.results.artist = String(a?.artist || '').slice(0, 120);
    if (!ui.results.items.length && !book.length) note = 'I could not find that one. Check the spelling, or add the artist’s name.';
  } catch (e) { if (me !== job) return; note = e?.code === 'none' ? 'Song search needs Claude, which is not available in this window.' : why(e); }
  busy = ''; if (note) say(note); keep(); render();
}
async function loadSong(o) {
  const me = ++job; busy = 'load:' + o.title + '|' + o.artist; render(); $('.lib [disabled]')?.scrollIntoView({ block: 'nearest' });
  try {
    const r = await askSong(`Find the guitar chords for the song ${JSON.stringify(o.title)} by ${JSON.stringify(o.artist)}${o.year ? ' (' + o.year + ')' : ''}. It must be this artist's version.`, true), s = r && r.found !== false && tidy(r);
    if (me !== job) return;
    if (s) { s.title = o.title; s.artist = o.artist || s.artist; s.play = ui.results?.want || s.orig.style; s.pat = s.orig.pattern.length ? 'orig' : 'slow'; ui.found = s; ui.song = '*'; ui.part = 'all'; } else say(String(r?.message || 'I could not find chords for that one. Try another version.').slice(0, 200));
  } catch (e) { if (me !== job) return; say(e?.code === 'none' ? 'Finding chords needs Claude, which is not available in this window.' : why(e)); }
  busy = ''; keep(); render(); if (ui.song === '*' && ui.view === 'songbook') scrollTo(0, 0);
}
const songAsk = q => `I am learning a song on guitar and searched for: ${JSON.stringify(q)}. Search the web if you can.
If more than one song could fit, or I only gave an artist, first show me a short numbered list (title, artist, year), add a few other songs by the most likely artist, and wait for me to choose. If it is clear, go straight on.
Then give the guitar chords for that artist's version. Put the JSON in one code block so I can copy it.
${RULES}`;
function useSong(text) {
  const a = HAND.json(text), s = a && a.found !== false && tidy(a);
  if (!s) return say(a?.message ? String(a.message).slice(0, 200) : 'That is not Claude’s song answer yet. Tap copy on the code box in Claude, then try again.');
  s.play = ui.results?.want || s.orig.style; s.pat = s.orig.pattern.length ? 'orig' : 'slow';
  Object.assign(ui, { found: s, song: '*', part: 'all' }); if (ui.fields) ui.fields['h-text'] = ''; keep(); render(); scrollTo(0, 0);
}
function handView(R) {
  const book = R.book.map(id => F.TUNES.find(t => t.id === id)).filter(Boolean);
  return `<div class="pg gap"><div class="head"><h2>${book.length ? 'Ready now' : 'Get the chords'}</h2><button class="bare" data-act="clear-results">Clear search</button></div>
  ${book.length ? `<div class="lib">${book.map(t => `<button data-act="tune-open" data-id="${t.id}">${esc(t.title)}<small>With the singing part on guitar</small></button>`).join('')}</div><h3>Or get another version</h3>` : ''}
  <p>Claude finds the chords for <b>${esc(R.q)}</b>, and asks which one you mean if there are several.</p>
  <ol class="steps"><li><a class="btn" data-act="hand-go" href="${esc(HAND.link(songAsk(R.q)))}" target="_blank" rel="noopener">Open Claude</a><p class="soft">If the box is empty, paste. The question is already copied. Then send.</p></li><li>When the answer appears, tap <b>copy</b> on the code box and come back here.</li><li><button data-act="hand-paste">Paste the song</button></li></ol>
  ${fold('hand', 'Paste it by hand instead', `<form class="gap" data-form="hand"><textarea id="h-text" data-keep rows="4" aria-label="Claude’s answer">${esc(f('h-text'))}</textarea><div><button class="alt">Use this</button></div></form>`)}</div>`;
}
function resultsView() {
  if (HAND) return handView(ui.results);
  const R = ui.results, on = busy.startsWith('load:') ? busy.slice(5) : '';
  const row = (o, i, set) => { const me = on === o.title + '|' + o.artist; return `<button data-act="choose" data-set="${set}" data-i="${i}" ${on ? 'disabled' : ''} class="${me ? 'busy' : ''}">${esc(o.title)}<small>${me ? 'Getting the chords, under a minute…' : esc([o.artist, o.year].filter(Boolean).join(', '))}</small>${o.about && !me ? `<small>${esc(o.about)}</small>` : ''}</button>`; };
  const book = R.book.map(id => F.TUNES.find(t => t.id === id)).filter(Boolean);
  return `<div class="pg gap"><div class="head"><h2>Which one do you mean?</h2><button class="bare" data-act="clear-results">Clear search</button></div>
  ${book.length ? `<div class="lib">${book.map(t => `<button data-act="tune-open" data-id="${t.id}">${esc(t.title)}<small>Ready now, with the singing part on guitar</small></button>`).join('')}</div>` : ''}
  ${busy === 'find' ? '<p>Looking for matching songs…</p>' : R.items.length ? `<div class="lib">${R.items.map((o, i) => row(o, i, 'items')).join('')}</div>` : book.length ? '' : '<p>No matches. Try adding the artist’s name.</p>'}
  ${R.more.length ? `<div><h3>More by ${esc(R.artist || R.items[0]?.artist || 'this artist')}</h3><div class="lib" style="margin-top:12px">${R.more.map((o, i) => row(o, i, 'more')).join('')}</div></div>` : ''}</div>`;
}
function openTune(t, play = 'solo') { job++; busy = ''; ui.found = { ...tuneSong(t), play, pat: 'slow', mode: 'tune' }; ui.song = '*'; ui.edit = false; ui.part = 'all'; keep(); render(); scrollTo(0, 0); }
async function rework(ask) {
  const s = current(); busy = 'ask'; say('Reworking the chords…');
  try {
    const slim = { title: s.title, artist: s.artist, key: s.key, capo: s.capo, bpm: s.bpm, beats: s.beats, strum: s.strum, sections: s.sections };
    const r = tidy(await askSong(`Here is a guitar chord arrangement: ${JSON.stringify(slim)}\nThe player asks: ${JSON.stringify(ask)}. Rework it to suit. Put the reworked version in the "${s.level || 'standard'}" array and keep the other arrays as they are unless the request needs them changed.`, false));
    if (!r) throw 0;
    patchSong({ capo: r.capo, key: r.key || s.key, strum: r.strum, tip: r.tip, sections: r.sections, beats: r.beats, shift: 0, orig: s.orig || null });
    if (ui.fields) ui.fields.ask = ''; say('Done. The chords below are the new version.');
  } catch (e) { say(why(e)); }
  busy = ''; keep(); render();
}

/* ---------- practice view ---------- */
const byDay = () => { const o = {}; Object.values(data.sessions).forEach(s => o[s.day] = (o[s.day] || 0) + s.secs); return o; };
function streak(d) { let n = 0, i = (d[dayOf()] || 0) >= 60 ? 0 : 1; while ((d[dayOf(back(i))] || 0) >= 60) { n++; i++; } return n; }
const running = () => ui.timer ? Math.floor((Date.now() - ui.timer.at) / 1000) : 0;
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
// Where the six strings sit in guitar.webp (2000 x 1000), low E first.
const WIRES = [[.3427,.3296,1.4248,.4372],[.3393,.3666,1.4342,.4685],[.3357,.4046,1.4439,.5006],[.3321,.4437,1.4537,.5335],[.3283,.4839,1.4638,.5671],[.3245,.5253,1.4742,.6015]];
const guitar = () => `<svg viewBox="0 0 2000 1000" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><image href="guitar.webp" width="2000" height="1000"/>${WIRES.map((w, i) => { const p = `x1="${w[0] * 2000}" y1="${w[1] * 1000}" x2="${w[2] * 2000}" y2="${w[3] * 1000}"`; return `<g class="str" data-s="${i}"><line ${p} stroke="transparent" stroke-width="36"/><line class="v" ${p} stroke="${i < 4 ? '#ffc990' : '#fff'}" stroke-width="${6 - i * .5}"/></g>`; }).join('')}</svg>`;
function vPractice() {
  const d = byDay(), today = (d[dayOf()] || 0) + running(), goal = prefs().goal, st = streak(d), list = songs();
  const first = (back(0).getDay() + 6) % 7 + 28, days = Array.from({ length: 35 }, (_, i) => { const n = first - i, k = dayOf(back(n)), v = d[k] || 0; return `<div class="${n < 0 ? 'fut' : v >= goal * 60 ? 'full' : v ? 'some' : ''} ${n ? '' : 'now'}" title="${k}: ${Math.round(v / 60)} min">${back(n).getDate()}</div>`; });
  const recent = Object.entries(data.sessions).sort((a, b) => b[1].at - a[1].at).slice(0, 6), week = Array.from({ length: 7 }, (_, i) => d[dayOf(back(i))] || 0).reduce((a, b) => a + b, 0);
  const opt = `<option value="">Free practice</option>` + list.map(s => `<option value="${esc(s.id)}" ${s.id === (ui.timer?.song ?? f('t-song')) ? 'selected' : ''}>${esc(s.title)}</option>`).join('');
  return `<div class="hero">${guitar()}<div class="wrap"><div class="card"><h1>${ui.timer ? 'Keep going' : st > 1 ? 'Keep the streak alive' : st ? 'Good start' : 'Pick it up today'}</h1>
  <div class="big"><span id="t-min">${ui.timer ? clock(running()) : Math.floor(today / 60)}</span> <small>${ui.timer ? 'and counting' : 'of ' + goal + ' min today'}</small></div>
  <div class="goal"><b style="width:${Math.min(100, today / 60 / goal * 100)}%"></b></div><div class="stats"><div><b>${st}</b>day streak</div><div><b>${Math.round(week / 60)}</b>min this week</div><div><b>${list.length}</b>${list.length === 1 ? 'song' : 'songs'}</div></div>
  <label>What are you playing?<select id="t-song" data-keep ${ui.timer ? 'disabled' : ''}>${opt}</select></label>
  <button data-act="${ui.timer ? 'stop' : 'start'}">${ui.timer ? 'Stop and save' : 'Start practising'}</button></div></div></div>
  <div class="wrap view"><div class="head"><div><h2>Songs I’m learning</h2></div><button class="alt" data-go="songbook">Find a song</button></div>
  ${list.length ? `<div class="songs">${list.map(s => { const b = best(s.id), secs = Object.values(data.sessions).filter(x => x.song === s.id).reduce((a, x) => a + x.secs, 0); return `<div class="pg song"><div class="top"><div><h3>${esc(s.title)}</h3><p class="soft">${esc(s.artist)}</p></div>${b ? ringy(b, 62) : ''}</div><div class="tok">${[...new Set(allChords(s))].slice(0, 6).map(c => `<button data-act="chord" data-n="${esc(c)}">${esc(c)}</button>`).join('')}</div><p class="soft">${Math.round(secs / 60)} min practised${b ? ', best take ' + b : ', no takes yet'}</p><div class="act"><button data-act="open" data-id="${esc(s.id)}">Open</button><button class="alt" data-act="rate" data-id="${esc(s.id)}">Record me</button><select id="st-${esc(s.id)}" data-status="${esc(s.id)}" aria-label="Progress on ${esc(s.title)}">${STATUS.map(x => `<option ${x === (s.status || 'Learning') ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>`; }).join('')}</div>`
    : `<div class="pg gap"><h3>${store === 'loading' ? 'Loading your songs…' : 'No songs yet'}</h3><ol class="steps"><li><b>Tune your guitar.</b> <button class="bare" data-go="tuner">Open the tuner</button></li><li><b>Pick a song.</b> <button class="bare" data-go="songbook">Find one</button></li><li><b>Practise it slowly.</b> The app shows you where your fingers go.</li><li><b>Record yourself.</b> You get a score and one thing to work on.</li></ol></div>`}
  <div class="two"><div class="pg gap"><div class="head"><h2>Last five weeks</h2><b>${Math.round(week / 60)} min in 7 days</b></div><div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<div class="hd">${x}</div>`).join('')}${days.join('')}</div><label style="max-width:200px">Daily goal in minutes<input id="goal" inputmode="numeric" value="${goal}"></label></div>
  <div class="pg gap"><h2>Practice log</h2>${recent.length ? `<ul>${recent.map(([id, s]) => `<li><span><b>${Math.max(1, Math.round(s.secs / 60))} min</b> ${esc(data.songs[s.song]?.title || 'Free practice')} <span class="soft">${new Date(s.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span></span><button class="bare" data-act="drop-session" data-id="${esc(id)}">Remove</button></li>`).join('')}</ul>` : '<p class="soft">Your sessions will appear here.</p>'}
  <form class="find" data-form="add-min"><label>Practised away from the app?<input id="add-min" inputmode="numeric" placeholder="Minutes today" required></label><button style="align-self:end">Add</button></form>${store === 'local' ? '<p class="soft">Saved in this browser only, because your Claude account storage is not available in this window.</p>' : ''}</div></div></div>`;
}

/* ---------- tuner ---------- */
const TUNINGS = { Standard: [40, 45, 50, 55, 59, 64], 'Half step down': [39, 44, 49, 54, 58, 63], 'Drop D': [38, 45, 50, 55, 59, 64], 'Open G': [38, 43, 50, 55, 59, 62], DADGAD: [38, 45, 50, 55, 57, 62] };
const tun = { on: false, lock: -1, done: new Set(), hist: [], hold: 0, quiet: 0, raf: 0, last: 0 };
const nn = m => (prefs().tuning === 'Half step down' ? M.FLAT : M.SHARP)[m % 12];
const PEGS = [[.156,.6111],[.148,.4402],[.14,.2692],[.86,.2692],[.852,.4402],[.844,.6111]];
function headstock() {
  const t = TUNINGS[prefs().tuning] || TUNINGS.Standard;
  return `<svg viewBox="60 60 870 1040" preserveAspectRatio="xMidYMax meet" aria-label="Headstock. Tap a peg to tune that string only."><image href="headstock.webp" width="990" height="1100"/>` + PEGS.map(([x, y], i) => `<g class="peg" data-peg="${i}" tabindex="0" role="button" aria-label="${nn(t[i])} string"><circle cx="${x * 990}" cy="${y * 1100}" r="92" fill="transparent"/><rect class="k" x="${x * 990 - 54}" y="${y * 1100 - 74}" width="108" height="148" rx="42"/><text x="${x * 990}" y="${y * 1100 + 19}" text-anchor="middle" font-family="Marcellus,Georgia,serif" font-size="${nn(t[i]).length > 1 ? 44 : 56}" font-weight="700" fill="#120e0d">${nn(t[i])}</text></g>`).join('') + '</svg>';
}
const arc = (r, a, b) => { const p = d => `${200 + r * Math.sin(d * Math.PI / 180)} ${214 - r * Math.cos(d * Math.PI / 180)}`; return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`; };
const gauge = () => `<svg viewBox="0 14 400 236" aria-hidden="true"><path d="${arc(186, -66, 66)}" fill="none" stroke="#ffffff1c" stroke-width="3"/><path d="${arc(186, -5, 5)}" fill="none" stroke="url(#abp)" stroke-width="12"/>${Array.from({ length: 21 }, (_, i) => { const a = (i - 10) * 6.6, L = i % 5 ? 9 : 18; return `<path d="M200 ${40}v${L}" stroke="${i % 5 ? '#6f6761' : '#e2d8c8'}" stroke-width="2" transform="rotate(${a} 200 214)"/>`; }).join('')}<g class="needle" id="needle"><path d="M197.500 128L200 26 202.500 128Z" fill="#dc8a4c"/></g></svg>`;
function vTuner() {
  const p = prefs();
  return `<div class="pg tuner">${headstock()}<div class="read"><h2>Tuner</h2><div class="meterbox" id="dial">${gauge()}<div class="note" id="tn">–</div></div><div class="act" style="justify-content:space-between"><span class="soft">Too low</span><span id="tc" class="soft"></span><span class="soft">Too high</span></div><p class="tell" id="tell">Press start, then pluck any string.</p>
  <div class="act" style="justify-content:center"><button data-act="tune">Start tuner</button><button class="alt" data-act="auto" id="auto">Finds the string for you</button></div>
  ${fold('tun', 'Different tuning (most songs use Standard)', `<div class="fields" style="grid-template-columns:repeat(2,minmax(0,1fr));text-align:left"><label>Tuning<select id="tuning">${Object.keys(TUNINGS).map(k => `<option ${k === p.tuning ? 'selected' : ''}>${k}</option>`).join('')}</select></label><label>Concert A (Hz)<input id="a4" inputmode="numeric" value="${p.a4}"></label></div>
  `)}
  <p class="soft">Tap a peg to hear its note and tune only that string.</p></div></div>`;
}
function pegs(now = -1) { document.querySelectorAll('.peg').forEach((g, i) => { g.classList.toggle('ok', tun.done.has(i)); g.classList.toggle('now', i === now); g.classList.toggle('lock', i === tun.lock); }); const a = $('#auto'); if (a) a.textContent = tun.lock < 0 ? 'Finds the string for you' : 'Back to automatic'; }
async function startTuner() {
  if (tun.on) return stopTuner();
  tun.on = true;
  try { tun.stream = await openMic(); } catch (e) { tun.on = false; const t = $('#tell'); if (t) t.textContent = 'You can still tune by ear: tap a peg to hear its note.'; return say(e.message); }
  if (ui.view !== 'tuner' || !tun.on) { tun.stream.getTracks().forEach(t => t.stop()); tun.on = false; return; }
  tun.src = ac.createMediaStreamSource(tun.stream); tun.an = ac.createAnalyser(); tun.an.fftSize = 4096; tun.src.connect(tun.an);
  tun.buf = new Float32Array(4096); tun.done.clear(); tun.hist = []; pegs();
  $('[data-act=tune]').textContent = 'Stop tuner'; $('#tell').textContent = 'Listening. Pluck one string.'; tick();
}
function stopTuner() {
  tun.on = false; cancelAnimationFrame(tun.raf); tun.stream?.getTracks().forEach(t => t.stop()); tun.src?.disconnect(); tun.stream = tun.src = null;
  const b = $('[data-act=tune]'); if (b) { b.textContent = 'Start tuner'; $('#tell').textContent = 'Press start, then pluck any string.'; }
}
function tick() {
  if (!tun.on) return; tun.raf = requestAnimationFrame(tick);
  if (performance.now() - tun.last < 55) return; tun.last = performance.now();
  if (performance.now() < (tun.mute || 0)) return;
  tun.an.getFloatTimeDomainData(tun.buf);
  const p = M.pitch(tun.buf, ac.sampleRate), P = prefs(), t = TUNINGS[P.tuning] || TUNINGS.Standard;
  if (!p.hz || p.clarity < .88) { if (++tun.quiet > 22) { tun.hist = []; tun.hold = 0; } return; }
  tun.quiet = 0;
  if (tun.hist.length && Math.abs(Math.log2(p.hz / tun.hist[tun.hist.length - 1])) > .04) { tun.hist = []; tun.hold = 0; }
  tun.hist.push(p.hz); if (tun.hist.length > 5) tun.hist.shift(); if (tun.hist.length < 2) return;
  const hz = [...tun.hist].sort((a, b) => a - b)[tun.hist.length >> 1], off = t.map(m => 1200 * Math.log2(hz / M.hz(m, P.a4)));
  const i = tun.lock >= 0 ? tun.lock : off.reduce((b, v, k) => Math.abs(v) < Math.abs(off[b]) ? k : b, 0), c = off[i], r = Math.round(c), ok = Math.abs(c) <= 4;
  tun.hold = ok ? tun.hold + 1 : 0; if (tun.hold >= 6) tun.done.add(i); else if (Math.abs(c) > 10) tun.done.delete(i);
  $('#tn').innerHTML = nn(t[i]) + `<small>${Math.floor(t[i] / 12) - 1}</small>`;
  $('#tc').textContent = (r > 0 ? '+' : '') + r + ' cents · ' + hz.toFixed(1) + ' Hz';
  $('#needle').style.transform = `rotate(${M.clamp(c * 1.32, -66, 66)}deg)`; $('#dial').classList.add('live'); $('#dial').classList.toggle('in', ok);
  $('#tell').textContent = tun.done.size === 6 ? 'All six are in tune. Off you go.' : ok ? 'In tune' : c < 0 ? (c < -60 ? 'Far too low. Tighten it slowly.' : 'Too low. Tighten a touch.') : c > 60 ? 'Far too high. Loosen it.' : 'Too high. Loosen a touch.';
  pegs(i);
}
function pickPeg(i) { tun.lock = i; tun.hist = []; tun.mute = performance.now() + 1500; play((TUNINGS[prefs().tuning] || TUNINGS.Standard)[i], 0, .8, prefs().a4); pegs(i); $('#tell').textContent = 'That is your ' + nn((TUNINGS[prefs().tuning] || TUNINGS.Standard)[i]) + '. Match it.'; }

/* ---------- chords view ---------- */
function vSongbook() {
  const s = current();
  if (s) return songView(s, ui.song !== '*');
  return `<div class="pg gap"><h2>Find a song</h2><form class="find" data-form="find"><input id="q" data-keep required maxlength="120" aria-label="Song or artist" placeholder="Song or artist" value="${esc(f('q'))}"><button ${busy === 'find' ? 'disabled' : ''}>${busy === 'find' ? 'Looking…' : 'Search'}</button></form><p class="soft">You can also type a chord, like F#m7, to see how to hold it.</p></div>
  ${ui.results ? resultsView() : bookView()}
  <div class="pg">${fold('manual', 'Add a song myself', `<form class="gap" data-form="manual"><div class="fields"><label>Title<input id="m-title" data-keep required maxlength="120" value="${esc(f('m-title'))}"></label><label>Artist<input id="m-artist" data-keep maxlength="120" value="${esc(f('m-artist'))}"></label><label>Speed in beats per minute<input id="m-bpm" data-keep inputmode="numeric" placeholder="90" value="${esc(f('m-bpm'))}"></label></div><label>Chords, one per bar<input id="m-chords" data-keep required placeholder="G D Em C" value="${esc(f('m-chords'))}"></label><div><button>Add song</button></div></form>`)}</div>`;
}

/* ---------- record and rate ---------- */
let take = null, result = null, coach = '';
const planFor = s => { const r = ui.rec, base = allChords(s, r.sec), bpm = num(r.bpm, s.bpm, 40, 220), sec = 60 / bpm * s.beats, n = Math.max(1, Math.min(base.length * r.loops, Math.floor(90 / sec))); return { chords: Array.from({ length: n }, (_, i) => base[i % base.length]), beats: s.beats, bpm }; };
const PARTS = [['chords', 'Right chords'], ['timing', 'Timing'], ['changes', 'Chord changes'], ['clean', 'Clean ringing']];
const tempoText = (b, of) => `Speed: ${b} beats a minute${b < of ? ', slower than the song' : b > of ? ', faster than the song' : ', same as the song'}`;
function vRecord() {
  const list = songs(), r = ui.rec, s = data.songs[r.song] || list[0];
  if (!s) return `<div class="pg gap"><h2>Record yourself</h2><p>${store === 'loading' ? 'Loading your songs…' : 'Add a song first, so I know which chords to listen for.'}</p><div><button data-go="songbook">Find a song</button></div></div>`;
  if (r.song !== s.id) { r.song = s.id; r.sec = 'all'; r.bpm = 0; }
  if (r.sec !== 'all' && !s.sections[r.sec]) r.sec = 'all';
  const p = planFor(s), secs = Math.round(p.chords.length * p.beats * 60 / p.bpm), past = Object.values(data.takes).filter(t => t.song === s.id).sort((a, b) => a.at - b.at).slice(-12);
  const opts = `<div class="gap"><div class="fields two2"><label class="drop">Which part?<select id="r-sec"><option value="all">The whole song</option>${s.sections.map((x, i) => `<option value="${i}" ${r.sec !== 'all' && +r.sec === i ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><label class="drop">How many times?<select id="r-loops">${[[1, 'Once'], [2, 'Twice'], [4, 'Four times']].map(([n, t]) => `<option value="${n}" ${n === r.loops ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
  <label><span id="bpm-v">${tempoText(p.bpm, s.bpm)}</span><input id="r-bpm" type="range" min="40" max="${Math.max(200, s.bpm)}" value="${p.bpm}"></label>
  <label class="row"><input type="checkbox" id="r-click" ${r.click ? 'checked' : ''}>Keep the clicks going while I play (headphones only)</label></div>`;
  return `<div class="pg gap"><div><h2>Record yourself</h2><p class="soft" style="margin-top:8px">Strum or pick along with the chords on screen. You’ll get a score and what to fix.</p></div><label class="drop">Which song?<select id="r-song">${list.map(x => `<option value="${esc(x.id)}" ${x.id === s.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></label>
  ${fold('ropt', 'Change the part or speed', opts)}
  <div class="lane" id="lane"><div class="nxt" id="l-top">${s.capo ? 'Capo on ' + s.capo + '. ' : ''}You’ll hear four clicks. Then play for ${secs} seconds</div><div class="hole"><svg viewBox="0 0 300 300" aria-hidden="true" id="l-beats">${Array.from({ length: p.beats }, (_, i) => { const w = 360 / p.beats, q = d => `${150 + 138 * Math.sin(d * Math.PI / 180)} ${150 - 138 * Math.cos(d * Math.PI / 180)}`; return `<path d="M${q(i * w + 3)}A138 138 0 ${w > 186 ? 1 : 0} 1 ${q((i + 1) * w - 3)}"/>`; }).join('')}</svg><div class="now${p.chords[0].length > 4 ? ' long' : ''}" id="l-now" data-act="chord" data-n="${esc(p.chords[0])}">${esc(p.chords[0])}</div></div><div class="nxt" id="l-next">Next: ${esc(p.chords[1] || '–')}</div><div class="lvl"><b id="l-lvl"></b></div><div class="act" style="justify-content:center"><button data-act="rec" id="rec-b">Start recording</button></div></div>
  ${fold('rup', 'Microphone not working? Upload a recording', `<div class="gap"><input type="file" id="r-file" accept="audio/*" aria-label="Recording"><p class="soft">Start playing from the first chord of the part you chose. Recordings are not kept, only the scores.</p></div>`)}</div>
  <div id="result">${result && result.song === s.id ? resultView() : ''}</div>
  ${past.length ? `<div class="pg gap"><h2>Your takes so far</h2><div class="takes">${past.map(t => `<div class="${t.score === best(s.id) ? 'top1' : ''}" style="height:${Math.max(17, t.score)}%" title="${new Date(t.at).toLocaleDateString('en-GB')}">${t.score}</div>`).join('')}</div><p class="soft">Oldest on the left. Best: ${best(s.id)}.</p></div>` : ''}`;
}
const verdict = n => n >= 90 ? 'That was properly good' : n >= 75 ? 'Nearly there' : n >= 55 ? 'Coming together' : n >= 35 ? 'Early days' : 'Slow it right down';
function facts(g) {
  const o = [];
  if (Math.abs(g.cents) > 15) o.push(`Your guitar sounded about ${Math.abs(g.cents)} cents ${g.cents < 0 ? 'flat' : 'sharp'}. Tune before the next take.`);
  o.push(`Strums landed ${g.ms} ms from the beat on average.`);
  if (Math.abs(g.drift) > 25) o.push(g.drift < 0 ? 'You sped up as you went.' : 'You slowed down as you went.');
  if (g.lateBeats > .25) o.push(`New chords arrived about ${g.lateBeats} of a beat late.`);
  g.missing.slice(0, 3).forEach(m => o.push(`The ${m.note} in ${m.chord} was barely sounding.`));
  return o;
}
function resultView() {
  const g = result.g;
  return `<div class="pg gap"><div class="res">${ringy(g.score, 190, 8)}<div><h2 style="margin-bottom:12px">${verdict(g.score)}</h2>${PARTS.map(([k, n]) => g.parts[k] === null ? '' : `<div class="meter">${n}<span><b style="width:${g.parts[k]}%"></b></span><em>${g.parts[k]}</em></div>`).join('')}</div></div>
  <div><h3 >What I heard, chord by chord</h3><div class="heard">${g.slots.map(s => `<div class="${s.ok >= .75 ? '' : s.ok >= .4 ? 'mid' : 'no'}">${esc(s.chord)}${s.ok < .75 ? `<small>${s.hits ? s.heard && s.heard !== s.chord ? 'sounded like ' + esc(s.heard) : 'unclear' : 'nothing played'}</small>` : ''}</div>`).join('')}</div></div>
  <ul>${facts(g).map(x => `<li>${esc(x)}</li>`).join('')}</ul>${result.url ? `<audio controls src="${result.url}"></audio>` : ''}
  <div><h3>Coach’s notes</h3>${coach ? '<p class="coach" id="coach"></p>' : '<button data-act="coach" style="margin-top:8px">Ask Claude what to work on</button>'}</div>
  <p class="soft">The score is measured from your sound: chords 45%, timing 25%, changes 15%, clean ringing 15%. It judges strummed chords, not solos or singing, and plain and coloured versions of a chord (G and Gmaj7) can be hard to tell apart.</p></div>`;
}
async function askCoach() {
  const g = result.g, s = data.songs[result.song]; coach = 'Thinking it over…'; drawResult();
  const a = await claudeAsk(); if (!a) { coach = 'Claude is not available in this window, but the measurements above still stand.'; return drawResult(); }
  const past = Object.values(data.takes).filter(t => t.song === s.id).sort((x, y) => x.at - y.at).slice(-6).map(t => ({ score: t.score, ...t.parts, bpm: t.bpm }));
  try {
    const { slots, ...rest } = g;
    await a(`You are a warm, direct guitar teacher writing in British English. A player recorded "${s.title}" and software measured it. You did not hear the audio: rely only on these numbers and do not claim to have heard anything.
Song tempo ${s.bpm} bpm, played at ${g.bpm}. Capo ${s.capo || 0}. Measurements (parts out of 100, ms = average distance from the beat, drift = ms change from first half to second, negative means rushing, lateBeats = how late new chords arrive, missing = chord notes that barely sounded, ignore the tuning unless cents is beyond 15): ${JSON.stringify(rest)}
Chord slots in order: ${slots.map(x => x.chord + (x.ok >= .75 ? ' good' : x.hits ? ' weak' + (x.heard ? ' (sounded like ' + x.heard + ')' : '') : ' not played')).join(', ')}
Recent takes, oldest first, this one last: ${JSON.stringify(past)}
Write under 130 words, plain text, no markdown or headings: one true thing that went well, the single biggest thing holding the score back and why, then one exact five-minute drill with chords and a tempo. Do not flatter a poor take.`, { cache: false, onText: ({ text }) => { coach = text; const c = $('#coach'); if (c) c.textContent = text; } });
  } catch (e) { coach = ''; drawResult(); say(why(e)); }
}
const drawResult = () => { const r = $('#result'); if (r && result) { r.innerHTML = resultView(); if (coach && $('#coach')) $('#coach').textContent = coach; } };

async function record() {
  if (take) return take.end ? finishTake() : cancelTake();
  const s = data.songs[ui.rec.song], plan = planFor(s), mine = take = { plan, song: s.id, chunks: [] };
  $('#rec-b').textContent = 'Opening the microphone…';
  try { mine.stream = await openMic(); } catch (e) { take = null; $('#rec-b').textContent = 'Start recording'; return say(e.message); }
  if (take !== mine) return mine.stream.getTracks().forEach(t => t.stop());
  const c = ac, beat = 60 / plan.bpm, sr = c.sampleRate;
  mine.src = c.createMediaStreamSource(mine.stream); mine.node = c.createScriptProcessor(4096, 1, 1); mine.mute = c.createGain(); mine.mute.gain.value = 0;
  mine.t0 = c.currentTime + .4 + 4 * beat; mine.len = plan.chords.length * plan.beats * beat; mine.end = mine.t0 + mine.len + .35; mine.beat = beat;
  mine.node.onaudioprocess = e => { const x = e.inputBuffer.getChannelData(0); mine.first ??= c.currentTime - x.length / sr; mine.chunks.push(new Float32Array(x)); let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); mine.level = p; };
  mine.src.connect(mine.node); mine.node.connect(mine.mute).connect(c.destination);
  for (let i = 0; i < 4; i++) click(mine.t0 - (4 - i) * beat, !i);
  if (ui.rec.click) for (let i = 0; i < plan.chords.length * plan.beats; i++) click(mine.t0 + i * beat, !(i % plan.beats));
  result = null; $('#result').innerHTML = ''; $('#rec-b').textContent = 'Stop'; document.querySelectorAll('#v-record select,#r-bpm,#r-file,#r-click').forEach(e => e.disabled = true);
  const draw = () => {
    if (take !== mine) return; const t = c.currentTime - mine.t0;
    if (c.currentTime > mine.end) return finishTake();
    const n = Math.floor(t / beat), i = Math.min(plan.chords.length - 1, Math.floor(n / plan.beats));
    if (t < 0) { $('#l-top').textContent = 'Get ready'; $('#l-now').textContent = Math.max(1, Math.min(4, -n)); $('#l-next').textContent = 'First chord: ' + plan.chords[0]; }
    else { $('#lane').classList.add('rec'); $('#l-top').textContent = 'Recording, ' + Math.max(0, Math.ceil(mine.len - t)) + ' seconds left'; $('#l-now').textContent = plan.chords[i]; $('#l-now').classList.toggle('long', plan.chords[i].length > 4); $('#l-next').textContent = plan.chords[i + 1] ? 'Next: ' + plan.chords[i + 1] : 'Last one'; }
    [...$('#l-beats').children].forEach((d, k) => d.classList.toggle('on', t >= 0 && k === n % plan.beats)); $('#l-lvl').style.width = Math.min(100, (mine.level || 0) * 160) + '%';
    mine.raf = requestAnimationFrame(draw);
  };
  draw();
}
function closeTake() { const t = take; take = null; if (!t) return; cancelAnimationFrame(t.raf); t.stream?.getTracks().forEach(x => x.stop()); t.src?.disconnect(); if (t.node) { t.node.onaudioprocess = null; t.node.disconnect(); } return t; }
function cancelTake() { closeTake(); render(); }
function finishTake() {
  const early = ac.currentTime < take.t0, t = closeTake(), sr = ac.sampleRate;
  if (early || !t.chunks.length) return render();
  const n = t.chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(n); let o = 0; t.chunks.forEach(c => { all.set(c, o); o += c.length; });
  gradeTake(all.slice(Math.max(0, Math.round((t.t0 - t.first) * sr))), sr, { ...t.plan, fixed: true }, t.song);
}
function wav(x, sr) {
  const step = sr > 30000 ? 2 : 1, n = Math.floor(x.length / step), b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr / step, true); b.setUint32(28, sr / step * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  let pk = .01; for (const v of x) pk = Math.max(pk, Math.abs(v));
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, (step === 2 ? (x[i * 2] + x[i * 2 + 1]) / 2 : x[i]) / pk * 30000, true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
function gradeTake(pcm, sr, plan, song) {
  if (result?.url) URL.revokeObjectURL(result.url);
  result = null; coach = ''; render(); $('#result').innerHTML = '<div class="pg"><h2>Listening back…</h2></div>'; $('#result').scrollIntoView({ block: 'center' });
  setTimeout(() => {
    let g; try { g = M.grade(pcm, sr, plan); } catch { g = { error: 'odd' }; }
    if (g.error) { $('#result').innerHTML = `<div class="pg gap"><h2>I couldn’t score that one</h2><p>${{ quiet: 'The microphone barely picked anything up. Move closer, about a foot from the soundhole.', few: 'I heard too few strums to judge. Move closer to the microphone and strum a little firmer.', short: 'That was too short. Play at least two chords.' }[g.error] || 'Something went wrong reading the recording.'} Nothing was saved.</p></div>`; return; }
    result = { g, song, url: wav(pcm, sr) };
    put('takes', uid(), { song, at: Date.now(), score: g.score, parts: g.parts, bpm: g.bpm });
    render(); $('#result').scrollIntoView({ block: 'start' });
  }, 60);
}
async function upload(file) {
  if (!file) return; const s = data.songs[ui.rec.song], c = audio();
  try { const b = await c.decodeAudioData(await file.arrayBuffer()), n = Math.min(b.length, 120 * b.sampleRate), x = new Float32Array(n); for (let k = 0; k < b.numberOfChannels; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) x[i] += d[i] / b.numberOfChannels; } gradeTake(x, b.sampleRate, { chords: allChords(s, ui.rec.sec), beats: s.beats, bpm: num(ui.rec.bpm, s.bpm, 40, 220), fixed: false }, s.id); }
  catch { say('That file could not be read as audio. An m4a, mp3 or wav recording should work.'); }
}

/* ---------- wiring ---------- */
const VIEWS = { practice: vPractice, tuner: vTuner, songbook: vSongbook, record: vRecord };
function render() {
  if (take?.stream) return; if (tp) stopTab();
  const el = $('#v-' + ui.view), a = document.activeElement, id = el.contains(a) && a.id, pos = id && a.selectionStart;
  if (tun.on && ui.view === 'tuner') return;
  for (const v in VIEWS) $('#v-' + v).hidden = v !== ui.view;
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-current', b.dataset.go === ui.view));
  el.innerHTML = VIEWS[ui.view]();
  if (ui.view === 'tuner') pegs(); if (coach && $('#coach')) $('#coach').textContent = coach;
  const n = id && document.getElementById(id); if (n) { n.focus({ preventScroll: true }); try { if (pos != null) n.setSelectionRange(pos, pos); } catch {} }
}
// Saved data arriving must not wipe a half-typed form.
let softT; function soft() { clearTimeout(softT); softT = setTimeout(() => { const a = document.activeElement; if (ui.edit || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox')) return softWait = true; if (tp) return softWait = true; render(); }, 40); }
let softWait = false; document.addEventListener('focusout', () => { if (softWait) { softWait = false; setTimeout(soft, 150); } });
function go(v, top = true) { if (!VIEWS[v]) v = 'practice'; if (take) closeTake(); if (tun.on) stopTuner(); stopTab(); ui.view = v; keep(); try { history.replaceState(null, '', '#' + v); } catch {} render(); if (top) scrollTo(0, 0); }
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS[v] && v !== ui.view) go(v); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopTab(); if (tun.on) stopTuner(); if (take) { closeTake(); render(); say('Recording stopped because the page was hidden.'); } } });
const addSession = (secs, song, at = Date.now()) => put('sessions', uid(), { day: dayOf(new Date(at)), secs, song: song || '', at });

const ACT = {
  start() { ui.timer = { at: Date.now(), song: $('#t-song').value }; keep(); render(); },
  stop() { let s = running(); const t = ui.timer; ui.timer = null; keep(); if (s > 10800) { s = 10800; say('That ran past three hours, so I saved three. Remove it from the log if you forgot to stop it.'); } else if (s < 20) say('Under twenty seconds, so I did not log it.'); else say('Logged. Well played.'); if (s >= 20) addSession(s, t.song, t.at); render(); },
  open(b) { ui.song = b.dataset.id; ui.edit = false; go('songbook', false); $('#song-view')?.scrollIntoView({ block: 'start' }); },
  rate(b) { ui.rec = { ...ui.rec, song: b.dataset.id, sec: 'all', bpm: 0 }; go('record'); },
  hear(b) { const all = M.shapes(b.dataset.n); if (all.length) strum(all[(ui.shape[b.dataset.n] || 0) % all.length]); },
  level(b) { patchSong({ level: b.dataset.k }); render(); },
  shift(b) {
    const S = current(), by = +b.dataset.by;
    if (S.tune) { const k = S.melody.k + by, t = tuneSong(F.TUNES.find(x => x.id === S.tune), k); if (readTune(t.melody, t).notes.some(n => n.m < 45 || n.m > 81)) return say('That is as far as this tune will comfortably go.'); patchSong({ melody: t.melody, sections: t.sections, key: t.key }); return render(); }
    if (S.play === 'solo') { if (S.melody) { patchSong({ melody: { ...S.melody, k: (S.melody.k || 0) + by } }); render(); } return; }
    const s = current(), n = (s.shift || 0) + +b.dataset.by; patchSong({ shift: n > 6 ? n - 12 : n < -5 ? n + 12 : n }); render(); },
  chord(b) { if (!take) openChord(b.dataset.n); }, 'chord-close'() { $('#sheet').close?.(); $('#sheet').removeAttribute('open'); },
  'chord-next'(b) { const n = b.dataset.n; ui.shape[n] = (ui.shape[n] || 0) + 1; keep(); openChord(n); ACT.hear(b); if (!tp) render(); },
  'hand-go'() { HAND.copy(songAsk(ui.results.q)); },
  async 'hand-paste'() { const t = await HAND.read(); if (t) return useSong(t); (ui.open ||= {}).hand = true; keep(); render(); say('Your phone did not allow that. Paste it into the box instead.'); },
  choose(b) { const o = ui.results?.[b.dataset.set]?.[+b.dataset.i]; if (o) loadSong(o); }, 'clear-results'() { job++; busy = ''; ui.results = null; if (ui.fields) ui.fields.q = ''; keep(); render(); },
  style(b) { patchSong({ play: b.dataset.k }); render(); }, pat(b) { patchSong({ pat: b.dataset.k }); render(); }, mode(b) { patchSong({ mode: b.dataset.k }); render(); },
  keyset(b) {
    const s = current(), t = F.TUNES.find(x => x.id === s.tune), g = t ? F.read(t.m, t.meter) : F.read(s.melody.text, s.melody.meter, allChords({ ...s, shift: 0 }), s.beats), k = b.dataset.k === 'easy' ? F.fit(g) : F.fit(g, t?.home || 0);
    if (t) { const n = tuneSong(t, k); patchSong({ melody: n.melody, sections: n.sections, key: n.key }); } else patchSong({ melody: { ...s.melody, k } });
    render();
  },
  'tab-play'() { tp ? stopTab() : playTab(); }, seek: seekTune, 'tune-open'(b) { openTune(F.TUNES.find(t => t.id === b.dataset.id)); },
  learn() { const s = { ...ui.found, id: uid(), created: Date.now(), status: 'Learning', notes: '' }; put('songs', s.id, s); ui.song = s.id; ui.found = null; keep(); say('Saved. It is on your Practice page now.'); render(); },
  edit() { ui.edit = !ui.edit; render(); },
  'close-song'() { ui.song = ''; ui.found = null; ui.edit = false; keep(); render(); scrollTo(0, 0); },
  'drop-song'(b) { if (b.dataset.sure) { ACT['close-song'](); put('songs', b.dataset.id, null); say('Removed. Your practice minutes are kept.'); render(); } else { b.dataset.sure = 1; b.textContent = 'Press again to remove it for good'; } },
  'drop-session'(b) { if (b.dataset.sure) { put('sessions', b.dataset.id, null); render(); } else { b.dataset.sure = 1; b.textContent = 'Sure?'; } },
  tune: startTuner, auto() { tun.lock = -1; tun.hist = []; pegs(); }, rec: record, coach: askCoach
};
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { if (g.dataset.go === 'songbook' && ui.view === 'songbook') ACT['close-song'](); return go(g.dataset.go); }
  const p = e.target.closest('[data-peg]'); if (p) return pickPeg(+p.dataset.peg);
  const b = e.target.closest('[data-act]'); if (b) { if (!b.disabled) ACT[b.dataset.act](b); return; }
  const bar = e.target.closest('[data-bar]'); if (bar && tabNow) return playTab(tabNow.bars[+bar.dataset.bar].t);
  if (e.target.id === 'sheet') ACT['chord-close']();
});
// Remember which sections are open at the tap itself, since the page may redraw before the toggle event.
document.addEventListener('click', e => { const d = e.target.closest('summary')?.parentElement; if (d?.id) { (ui.open ||= {})[d.id] = !d.open; keep(); } }, true);
document.addEventListener('keydown', e => { const p = e.target.closest?.('[data-peg]'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickPeg(+p.dataset.peg); } });
function ringString(g) { g.classList.remove('on'); g.getBoundingClientRect(); g.classList.add('on'); play(M.OPEN[+g.dataset.s], 0, .4); }
document.addEventListener('pointerdown', e => { const g = e.target.closest('.str'); if (g) ringString(g); });
document.addEventListener('pointerover', e => { const g = e.target.closest?.('.str'); if (g && e.buttons) ringString(g); });
const FORM = {
  hand() { useSong($('#h-text').value); },
  find() { const q = $('#q').value.trim(); if (!q || busy) return; if (M.parse(q)) return openChord(M.parse(q).name); document.activeElement.blur(); searchSongs(q); },
  'own-tune'() {
    const s = current(), text = $('#own-t').value.trim(), meter = +$('#own-m').value, g = F.read(text, meter);
    if (g.bad.length) return say('I could not read: ' + g.bad.slice(0, 4).join(', ') + '. Use 6-3 for string and fret, or a note like E4.'); if (!g.notes.length) return say('Write at least one note first.');
    const low = g.notes.some(n => n.pos && n.pos.s < 2); patchSong({ melody: { text, meter, k: 0, src: 'you' }, mode: low ? 'tune' : s.mode || 'full' }); delete ui.fields?.['own-t']; if (ui.open) ui.open.own = false; keep(); render(); say(g.odd ? 'Done. Some bars do not add up to ' + meter + ' beats, so I moved the bar lines.' : 'Your tab is ready.');
  },
  ask() { const q = $('#ask').value.trim(); if (q && !busy) rework(q); },
  manual() { const c = clean($('#m-chords').value); if (!c.length) return say('I could not read any chords there. Try something like G D Em C.'); const s = { id: uid(), title: $('#m-title').value.trim(), artist: $('#m-artist').value.trim(), key: '', capo: 0, bpm: num($('#m-bpm').value, 90, 40, 220), beats: 4, strum: '', tip: '', sections: [{ name: 'Song', easy: [], standard: c, rich: [] }], level: 'standard', shift: 0, status: 'Learning', notes: '', created: Date.now() }; ['m-title', 'm-artist', 'm-bpm', 'm-chords'].forEach(k => delete ui.fields?.[k]); put('songs', s.id, s); ui.song = s.id; keep(); render(); say('Added to your songs.'); },
  'save-song'(fm) { const s = current(), v = n => fm.elements[n].value, lvl = s.level || 'standard'; const sections = s.sections.map((x, i) => { const c = clean(v('s' + i)); return c.length ? { ...x, [lvl]: c } : x; }); ui.edit = false; patchSong({ title: v('title').trim() || s.title, artist: v('artist').trim(), bpm: num(v('bpm'), s.bpm, 40, 220), beats: num(v('beats'), s.beats, 1, 8), capo: num(v('capo'), 0, 0, 11), notes: v('notes').slice(0, 2000), sections }); say('Saved.'); render(); },
  'add-min'() { const n = num($('#add-min').value, 0, 1, 600); if (!n) return say('Enter the minutes as a number.'); addSession(n * 60, ''); $('#add-min').value = ''; document.activeElement.blur(); render(); }
};
document.addEventListener('submit', e => { e.preventDefault(); FORM[e.target.dataset.form]?.(e.target); });
document.addEventListener('input', e => { if (e.target.id === 'speed') { ui.speed = +e.target.value; $('#sp-v').textContent = speedText(ui.speed); keep(); } if (e.target.id === 'r-bpm') { ui.rec.bpm = +e.target.value; $('#bpm-v').textContent = tempoText(ui.rec.bpm, data.songs[ui.rec.song]?.bpm); keep(); } });
document.addEventListener('change', e => {
  const t = e.target, r = ui.rec;
  if (t.dataset.pick) return ACT[t.dataset.pick]({ dataset: { k: t.value } });
  if (t.dataset.status) return put('songs', t.dataset.status, { ...data.songs[t.dataset.status], status: t.value });
  switch (t.id) {
    case 'r-song': Object.assign(r, { song: t.value, sec: 'all', bpm: 0 }); break; case 'r-sec': r.sec = t.value; break; case 'r-loops': r.loops = +t.value; break; case 'r-bpm': break;
    case 'tab-loop': ui.loop = t.checked; return keep(); case 'part': ui.part = t.value; break; case 'r-click': r.click = t.checked; return keep(); case 'r-file': return upload(t.files[0]);
    case 'tuning': setPref({ tuning: t.value }); stopTuner(); tun.lock = -1; tun.done.clear(); break; case 'a4': setPref({ a4: num(t.value, 440, 415, 466) }); break; case 'goal': setPref({ goal: num(t.value, 20, 1, 600) }); break;
    default: return;
  }
  keep(); render();
});
setInterval(() => { if (ui.timer && ui.view === 'practice') { const e = $('#t-min'); if (e) e.textContent = clock(running()); } }, 1000);
if (VIEWS[location.hash.slice(1)]) ui.view = location.hash.slice(1);
if (!VIEWS[ui.view]) ui.view = 'practice';
render(); openStore();
}
