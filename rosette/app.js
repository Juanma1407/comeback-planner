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
  if (store === 'local') window.AppSync?.touch('rosette');
}
// Another tab or a sync may have saved since: always work from what is stored.
const reread = () => { if (store !== 'local') return; let diff = false; for (const k in data) { const v = local.get(k, {}); if (JSON.stringify(v) !== JSON.stringify(data[k])) { data[k] = v; diff = true; } } if (diff) soft(); };
function startSync() {
  addEventListener('storage', e => { if (e.key?.startsWith('sixstring-') && e.key !== 'sixstring-ui') reread(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reread(); });
  if (window.AppSync?.ready() && location.protocol.startsWith('http')) AppSync.start('rosette', { busy: () => ui.edit || !!take, changed: reread, status: () => { const p = $('#syncline'); if (p) p.textContent = AppSync.text('rosette'); } });
}
const syncBox = () => { if (!window.AppSync?.ready()) return '<p class="soft">Your songs and practice are saved on this phone only.</p>'; const u = AppSync.session();
  return u ? `<p class="soft"><span id="syncline" role="status">${esc(AppSync.text('rosette'))}</span> Signed in as ${esc(u.email)}.${window.parent === window ? ' <button class="bare" data-act="sync-out">Sign out</button>' : ''}</p>`
    : `<p class="soft" id="syncline" role="status">${esc(AppSync.text('rosette'))}</p>` + fold('sync', 'Sync with your Comeback Planner', '<form class="gap" data-form="sync-in"><p class="soft">Use the same email and password as your planner. You only do this once.</p><label>Email<input id="sy-mail" type="email" autocomplete="username" required></label><label>Password<input id="sy-pw" type="password" autocomplete="current-password" required></label><button>Sign in to sync</button></form>'); };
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
    render(); return startSync();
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
let ac, bus;
// On an iPhone this kind of sound counts as a ringtone unless told otherwise, so the silent switch mutes it.
let hush = null;
function loud(mic) {
  if (navigator.audioSession) { const t = mic ? 'play-and-record' : 'playback'; try { if (navigator.audioSession.type !== t) navigator.audioSession.type = t; } catch {} return; }
  if (!/iP(hone|ad|od)/.test(navigator.userAgent) || mic) return;
  if (!hush) { const n = 8000, v = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); for (let i = 0; i < n; i++) v.setUint8(44 + i, 128); hush = new Audio(URL.createObjectURL(new Blob([v], { type: 'audio/wav' }))); hush.loop = true; }
  hush.play().catch(() => {});
}
const micOn = () => !!(tun.on || take);
const audio = () => {
  loud(micOn());
  if (!ac || ac.state === 'closed') {
    ac = new (window.AudioContext || window.webkitAudioContext)(); for (const k in plucks) delete plucks[k];
    const squash = ac.createDynamicsCompressor(); bus = ac.createGain(); bus.gain.value = 2; squash.threshold.value = -14; squash.ratio.value = 6; bus.connect(squash).connect(ac.destination);
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
  return ac;
};
const plucks = {};
function play(midi, when = 0, vol = .5, a4 = 440) {
  const c = audio(), key = midi + ':' + a4;
  if (!plucks[key]) { const x = M.pluck(M.hz(midi, a4), c.sampleRate, 2.6, .9), b = c.createBuffer(1, x.length, c.sampleRate); b.getChannelData(0).set(x); plucks[key] = b; }
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = plucks[key]; g.gain.value = vol; s.connect(g).connect(bus); s.start(c.currentTime + when);
}
const strum = (fr, low = 0, open = null) => fr.map((x, i) => x < 0 ? null : open ? open[i] + x : M.OPEN[i] + x + (i ? 0 : low)).filter(m => m !== null).forEach((m, i) => play(m, i * .035, .28));
function click(at, hi) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hi ? 1500 : 1000; g.gain.setValueAtTime(.35, at); g.gain.exponentialRampToValueAtTime(.001, at + .06); o.connect(g).connect(ac.destination); o.start(at); o.stop(at + .07); }

const NO_MIC = 'The microphone is not available. Allow it for this app in your phone’s settings, then press the button again.';
async function openMic() {
  audio();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error(NO_MIC);
  loud(true);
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
const TUNINGS = { Standard: [40, 45, 50, 55, 59, 64], 'Half step down': [39, 44, 49, 54, 58, 63], 'Whole step down': [38, 43, 48, 53, 57, 62], 'Drop D': [38, 45, 50, 55, 59, 64], 'Drop C#': [37, 44, 49, 54, 58, 63], 'Drop C': [36, 43, 48, 53, 57, 62], 'Double drop D': [38, 45, 50, 55, 59, 62], 'Open D': [38, 45, 50, 54, 57, 62], 'Open E': [40, 47, 52, 56, 59, 64], 'Open G': [38, 43, 50, 55, 59, 62], DADGAD: [38, 45, 50, 55, 57, 62], 'Low C (C A D G B E)': [36, 45, 50, 55, 59, 64], 'Iris (B D D D D D)': [35, 38, 50, 50, 62, 62] };
const here = () => ui.view === 'songbook' ? current() : null;
const isOwnTuning = s => { const t = tuningOf(s); return t !== 'Standard' && !TUNE_BY[t]; };
const tuningOf = s => { const t = String(s?.orig?.tuning || 'Standard'); if (s?.midi && !TUNINGS[t]) TUNINGS[t] = s.midi; return TUNINGS[t] ? t : /whole|full|D standard/i.test(t) ? 'Whole step down' : /half|E ?(b|flat|\u266d)/i.test(t) ? 'Half step down' : Object.keys(TUNINGS).find(k => t.toLowerCase().includes(k.toLowerCase())) || 'Standard'; };
// How far everything is lowered, and how much further the 6th string goes in the drop tunings.
const TUNE_BY = { 'Half step down': [-1, 0], 'Whole step down': [-2, 0], 'Drop D': [0, -2], 'Drop C#': [-1, -2], 'Drop C': [-2, -2] };
const lowOf = () => ui.view === 'songbook' && current() ? (TUNE_BY[tuningOf(current())] || [0, 0])[1] : 0;
function shapesOf(n) {
  const mine = here()?.fr?.[n]; if (mine) return [mine, ...M.shapes(n).filter(x => x.join() !== mine.join() && !isOwnTuning(here()))];
  const low = lowOf(), all = M.shapes(n); if (!low) return all;
  return all.map(f => { const o = [...f]; if (o[0] >= 0) { o[0] -= low; const d = o.filter(x => x > 0); if (Math.max(...d) - Math.min(...d) > 3) o[0] = -1; } else if (M.parse(n).root === 2 && o[2] === 0) o[0] = 0; return o; });
}
function shapeCard(n) {
  const all = shapesOf(n), i = (ui.shape[n] || 0) % (all.length || 1);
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
  const all = shapesOf(n), d = $('#sheet'); if (!all.length) return say('I don’t have a shape for ' + n + '.');
  const i = (ui.shape[n] || 0) % all.length;
  d.innerHTML = `<div class="head"><h2 id="sheet-t">${esc(n)}</h2><button class="alt" data-act="chord-close">Close</button></div><div class="sheet"><div>${chordSVG(all[i], n, true)}</div><div class="gap"><ol>${howTo(all[i]).map(x => `<li>${x}</li>`).join('')}</ol><p class="soft">In the picture, the left line is your thickest string and the top is the headstock end. Pearl dots are where your fingers go.</p><div class="act"><button data-act="hear" data-n="${esc(n)}">Hear it</button>${all.length > 1 ? `<button class="alt" data-act="chord-next" data-n="${esc(n)}">Another way (${i + 1} of ${all.length})</button>` : ''}</div></div></div>`;
  if (!d.open) { d.showModal ? d.showModal() : d.setAttribute('open', ''); }
}

/* ---------- songs ---------- */
const chordsOf = (s, sec, level = s.level || 'standard') => (sec[level]?.length ? sec[level] : sec.standard?.length ? sec.standard : sec.easy || []).map(c => M.transpose(c, s.shift || 0));
const allChords = (s, sec = 'all') => s.sections.filter((_, i) => sec === 'all' || i === +sec).flatMap(x => chordsOf(s, x));
const clean = list => (Array.isArray(list) ? list : String(list || '').split(/[\s|,]+/)).map(c => M.parse(c)?.name).filter(Boolean).slice(0, 200);
const best = id => Math.max(0, ...Object.values(data.takes).filter(t => t.song === id).map(t => t.score));
const STATUS = ['Learning', 'Polishing', 'Got it'];

/* ---------- playing styles: strummed, picked, or a solo that carries the tune ---------- */
const F = Finger;
const PLAY = [['strum', 'Strumming'], ['pick', 'Fingerpicking'], ['solo', 'Fingerstyle']];
const CHORDS = [['easy', 'Simplified'], ['standard', 'Original'], ['rich', 'Extended']];
const MODES = [['tune', 'Melody'], ['bass', 'Melody + bass'], ['full', 'Full arrangement']];
const KEYS = [['home', 'Original key'], ['easy', 'Easiest key']];
const VID = [['tab', 'As in the video']];
const lensOf = (s, sec = 'all') => s.sections.some(x => x.len) ? s.sections.filter((_, i) => sec === 'all' || i === +sec).flatMap(x => x.len || chordsOf(s, x).map(() => s.beats)) : null;
const drop = (id, label, list, act, on, help = '') => `<label class="drop">${label}<select id="${id}" data-pick="${act}">${list.map(([k, n]) => `<option value="${esc(k)}" ${k === on ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>${help ? `<span class="soft">${help}</span>` : ''}</label>`;
const fold = (id, title, body) => `<details id="${id}" ${ui.open?.[id] ? 'open' : ''}><summary>${title}</summary>${body}</details>`;
const tubeLink = s => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${s.title} ${s.artist || ''} guitar lesson`);
function readTune(m, s) { return F.shiftBy(F.read(m.text, m.meter, s ? s.sections.flatMap(x => chordsOf({ ...s, shift: 0 }, x, 'standard')) : [], s?.beats), m.k || 0); }
function tuneSong(t, k = F.fit(F.read(t.m, t.meter), t.home || 0)) {
  const g = F.shiftBy(F.read(t.m, t.meter), k), names = g.bars.filter((b, i) => i || b.len === t.meter).map(b => [...g.chords].reverse().find(c => c.t <= b.t + .01)?.name).filter(Boolean);
  return { title: t.title, artist: t.by, key: M.transpose(t.key, k), capo: 0, bpm: t.bpm, beats: t.meter, strum: '', tip: '', confidence: '', sections: [{ name: 'Song', easy: names, standard: names, rich: names }], sources: [], level: 'standard', shift: 0, play: 'solo', mode: 'full', tune: t.id, melody: { text: t.m, meter: t.meter, k, src: 'book' } };
}
let tabNow = null;
function tabOf(s) {
  const part = s.sections[ui.part] ? ui.part : 'all', low = (TUNE_BY[tuningOf(s)] || [0, 0])[1];
  if (s.play === 'pick') { const a = F.pick(allChords(s, part), s.beats, s.pat === 'orig' && s.orig?.pattern.length ? s.orig.pattern : s.pat || 'roll', lensOf(s, part), n => { const all = shapesOf(n); return all[(ui.shape[n] || 0) % (all.length || 1)]; }); if (low) a.notes.forEach(n => { if (n.s === 0) n.low = low; }); return a; }
  if (s.play === 'tab') {
    // The whole song: the video's own tab where it gave some, and the chords, played its way, everywhere else.
    const o = { notes: [], bars: [], chords: [], len: 0 }, fill = s.fill || (s.strum ? 'strum' : 'pick');
    const add = (names, lens, label) => {
      if (!names.length) return; const t0 = o.len, a = fill === 'pick' ? F.pick(names, s.beats, s.pat || 'roll', lens, n => { const all = shapesOf(n); return all[(ui.shape[n] || 0) % (all.length || 1)]; }) : strumOn(s, names, lens, low);
      if (low && fill === 'pick') a.notes.forEach(n => { if (n.s === 0) n.low = low; });
      a.notes.forEach(n => o.notes.push({ ...n, t: n.t + t0 })); a.bars.forEach((x, k) => o.bars.push({ t: x.t + t0, len: x.len, sec: k ? '' : label })); a.chords.forEach(x => o.chords.push({ t: x.t + t0, name: x.name })); o.len += a.len;
    };
    s.sections.forEach((x, i) => {
      if (part !== 'all' && i !== +part) return; const names = chordsOf(s, x), lens = x.len || names.map(() => s.beats);
      if (!x.tab?.length) return add(names, lens, x.name + ' (chords only, no tab in the answer)');
      let t = o.len; const from = t;
      x.tab.forEach((b, k) => { o.bars.push({ t, len: s.beats, sec: k ? '' : x.name }); b.forEach(([at, st, fr]) => o.notes.push({ t: t + at, s: st, f: fr, v: st < 3 ? 'b' : 'i' })); t += s.beats; });
      o.len = t; let c = from, k = 0; for (; k < names.length && c < t; c += lens[k++]) if (o.chords[o.chords.length - 1]?.name !== names[k]) o.chords.push({ t: c, name: names[k] });
      // Chords that run on past the end of the tab are not thrown away.
      add(names.slice(k), lens.slice(k), x.name + ', the rest of it');
    });
    return o;
  }
  if (s.play === 'solo' && s.melody) return F.arrange(readTune(s.melody, s), s.mode || 'full');
  if (s.play === 'solo') return null;
  return strumOn(s, allChords(s, part), lensOf(s, part), low);
}
function strumOn(s, names, lens, low) {
  // Strumming: down, down up, up down up, with quicker songs strummed half as often.
  const notes = [], bars = [], chords = [], P = s.bpm > 145 ? { 4: [0, 4, -6] } : { 4: [0, 2, -3, -5, 6, -7], 3: [0, 2, -3, 4, -5] };
  const own = s.strum && /^[DUX-]+$/.test(s.strum) && (s.strum.length === s.beats * 2 || s.strum.length === s.beats * 4) ? s.strum : '', step = own ? s.beats / own.length : .5; let t = 0;
  names.forEach((name, k) => {
    const L = lens?.[k] || s.beats, all = shapesOf(name), fr = all[(ui.shape[name] || 0) % (all.length || 1)], hits = []; bars.push({ t, len: L }); chords.push({ t, name });
    if (own) for (let h = 0; h < L / step - .01; h++) { const c = own[Math.round((t + h * step) / step) % own.length]; if (c === 'D' || c === 'U' || !h) hits.push([h * step, c === 'U']); }
    else (P[L] || Array.from({ length: Math.ceil(L) }, (_, i) => i * 2)).forEach(h => hits.push([Math.abs(h) / 2, h < 0]));
    if (fr) hits.forEach(([at, up]) => { const on = fr.map((f, i) => [f, i]).filter(x => x[0] >= 0), set = up ? on.slice(-4).reverse() : on; set.forEach(([f, i], j) => notes.push({ t: t + at, d: j * .016, s: i, f, v: up ? 'u' : 's', low: i ? 0 : low })); });
    t += L;
  });
  return { notes, bars, chords, len: t };
}
function tabView(a) {
  const Y = s => 28 + (5 - s) * 16;
  return `<div class="tab" id="tab">${a.bars.map((b, k) => {
    const X = t => 24 + (t - b.t) / b.len * 268, mine = a.notes.map((n, i) => [n, i]).filter(([n]) => n.t >= b.t - .001 && n.t < b.t + b.len - .001), at = {};
    mine.forEach(([n]) => { const h = n.v === 's' ? '↓' : n.v === 'u' ? '↑' : F.hand(n), l = at[n.t] ||= []; if (!/[↓↑]/.test(h) || !l.includes(h)) l.push(h); });
    return `${b.sec ? `<h3 class="tsec">${esc(b.sec)}</h3>` : ''}<div class="bar" data-bar="${k}" title="Play from here"><svg viewBox="0 0 300 140" role="img" aria-label="Bar ${k + 1}: ${mine.map(([n]) => `string ${6 - n.s} fret ${n.f}`).join(', ')}">${[0, 1, 2, 3, 4, 5].map(s => `<path d="M6 ${Y(s)}H294" stroke="${s < 4 ? '#8a5f3a' : '#8f8b86'}" stroke-width="${1.7 - s * .16}"/>`).join('')}<path d="M6 28V108M294 28V108" stroke="#8d837b" stroke-width="1.5"/>${a.chords.filter(c => c.t >= b.t - .001 && c.t < b.t + b.len - .001).map(c => `<text x="${X(c.t) - 7}" y="15" font-size="15" font-family="Marcellus,Georgia,serif" fill="#74d9c3">${esc(c.name)}</text><rect class="ch" data-act="chord" data-n="${esc(c.name)}" x="${X(c.t) - 14}" y="-4" width="${22 + c.name.length * 9}" height="25" fill="transparent"/>`).join('')}${mine.map(([n, i]) => `<g class="nt ${n.v}" data-n="${i}"><circle cx="${X(n.t)}" cy="${Y(n.s)}" r="9"/><text x="${X(n.t)}" y="${Y(n.s) + 5}">${n.f}</text></g>`).join('')}${Object.entries(at).map(([t, h]) => `<text x="${X(+t)}" y="131" font-size="13" text-anchor="middle" fill="#aaa097">${[...new Set(h)].join('')}</text>`).join('')}</svg></div>`;
  }).join('')}</div>`;
}
const speedText = p => `Speed ${p}%`;
function player(s) {
  const p = ui.speed || 100;
  return `<div class="play"><button data-act="tab-play" id="tab-b">${tp ? 'Stop' : 'Listen'}</button><label><span id="sp-v">${speedText(p)}</span><input id="speed" type="range" min="30" max="120" step="5" value="${p}"></label><label class="row"><input type="checkbox" id="tab-loop" ${ui.loop ? 'checked' : ''}>Repeat</label></div>`;
}
const reading = solo => fold('read', 'How do I read this?', `<ul class="plain"><li>The six lines are your strings. The <b>top line is the thinnest</b> string.</li><li>The number is the <b>fret to press</b>. 0 means play it open.</li><li>Read left to right. Numbers stacked on top of each other are played together.</li><li>The letters below are your plucking hand: <b>p</b> thumb, <b>i</b> index, <b>m</b> middle, <b>a</b> ring.</li>${solo ? '<li><b>Pearl</b> numbers are the tune, so play them loudest. <b class="t">Orange</b> is the bass, for your thumb. Plain ones stay quiet.</li>' : '<li><b class="t">Orange</b> numbers are for your thumb.</li>'}<li>Tap a bar to start from there, or tap a chord name to see how to hold it.</li></ul>`);
function styleBody(s) {
  if (s.play === 'pick' || s.play === 'tab') { tabNow = tabOf(s); return `${player(s)}${reading(false)}${tabNow.notes.length ? tabView(tabNow) : s.play === 'tab' ? '<p>The answer had no tab for this section. Try another section, or choose Strumming.</p>' : '<p>I could not find shapes for these chords.</p>'}`; }
  const own = fold('own', s.melody?.src === 'you' ? 'Edit my notes' : 'I have the notes: let me type them in', `<form class="gap" data-form="own-tune"><label>Notes<textarea id="own-t" data-keep rows="4" maxlength="6000" placeholder="6-0 6-3 5-0:2 | 6-0 6-3 5-1">${esc(f('own-t') || (s.melody?.src === 'you' ? s.melody.text : ''))}</textarea></label><ul class="plain"><li><b>6-3</b> means 6th string, 3rd fret.</li><li><b>6-3:2</b> means hold it for 2 beats. With nothing after it, a note lasts 1 beat.</li><li><b>r</b> is a rest, <b>|</b> starts a new bar, and <b>{G}</b> puts a G chord underneath.</li><li>You can also use note names, such as <b>E4</b>.</li></ul><div class="act"><label style="width:150px">Beats in a bar<select id="own-m">${[4, 3, 2, 6].map(n => `<option ${n === (s.melody?.meter || s.beats) ? 'selected' : ''}>${n}</option>`).join('')}</select></label><button style="align-self:end">Make my tab</button></div></form>`);
  const less = `<p>${(s.lessons || []).filter(x => /^https:\/\//.test(x.url)).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title || 'Lesson')}</a><br>`).join('')}<a href="${esc(tubeLink(s))}" target="_blank" rel="noopener">Watch a lesson for this song on YouTube</a></p>`;
  if (!s.melody) return `<div class="gap">${s.noTune ? `<p>${esc(s.noTune)}</p><div><button data-act="style" data-k="pick">Pick the chords instead</button></div>` : `<p>I don’t have the melody for this one, only its chords. Newer melodies are in copyright, so I can’t write them out. Watch a lesson, or type the notes in below and I’ll add the bass and chords.</p><div><button data-act="style" data-k="pick">Fingerpick the chords</button></div>`}${less}${own}</div>`;
  tabNow = tabOf(s);
  return `${player(s)}${reading(true)}${tabView(tabNow)}${less}${s.melody.src === 'book' ? '' : own}`;
}

/* tab playback */
let tp = null;
function stopTab() { if (!tp) return; const t = tp; tp = null; clearInterval(t.timer); cancelAnimationFrame(t.raf); t.live.forEach(([g, n]) => { try { g.gain.cancelScheduledValues(0); g.gain.setTargetAtTime(0, ac.currentTime, .03); n.stop(ac.currentTime + .2); } catch {} }); document.querySelectorAll('.nt.hit,[data-bar].here').forEach(e => e.classList.remove('hit', 'here')); const b = $('#tab-b'); if (b) b.textContent = 'Listen'; }
function playTab(from = 0) {
  stopTab(); const s = current(), a = tabNow; if (!s || !a?.notes.length) return; const c = audio();
  const spb = () => 60 / (s.bpm * (ui.speed || 100) / 100), me = tp = { live: [], strings: {}, i: a.notes.findIndex(n => n.t >= from - .001), beat: from, at: c.currentTime + .15, spb: spb(), marks: [], bar: -1 };
  const open = s.video ? TUNINGS[tuningOf(s)] : null, cap = s.play !== 'solo' ? (s.capo || 0) + (open ? 0 : (TUNE_BY[tuningOf(s)] || [0])[0]) : 0; setTimeout(() => { if (tp === me && c.state !== 'running') { stopTab(); ac?.close().catch(() => {}); ac = null; say('Your phone paused the sound. Tap Listen again.'); } }, 1200);
  const feed = () => {
    if (tp !== me) return; const sp = spb();
    if (sp !== me.spb) { const now = me.beat + (c.currentTime - me.at) / me.spb; me.beat = now; me.at = c.currentTime; me.spb = sp; }
    for (;;) {
      if (me.i >= a.notes.length) { const end = me.at + (a.len - me.beat) * me.spb; if (c.currentTime < end - .25) return; if (ui.loop) { me.beat = 0; me.at = end; me.i = 0; me.marks = me.marks.filter(m => m.w > c.currentTime - 1); continue; } if (c.currentTime > end) stopTab(); return; }
      const n = a.notes[me.i], when = me.at + (n.t - me.beat) * me.spb; if (when > c.currentTime + .25) return;
      const w = Math.max(when, c.currentTime) + (n.d || 0), midi = (open ? open[n.s] : M.OPEN[n.s] + (n.low || 0)) + n.f + cap, key = midi + ':440';
      if (!plucks[key]) { const x = M.pluck(M.hz(midi), c.sampleRate, 2.6, .9), b = c.createBuffer(1, x.length, c.sampleRate); b.getChannelData(0).set(x); plucks[key] = b; }
      const o = c.createBufferSource(), g = c.createGain(); o.buffer = plucks[key]; g.gain.setValueAtTime(n.v === 'm' ? .62 : n.v === 'b' ? .42 : n.v === 'u' ? .15 : .22, w); o.connect(g).connect(bus); o.start(w);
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
      if (k !== me.bar) { me.bar = k; $('[data-bar].here')?.classList.remove('here'); const e = $(`[data-bar="${k}"]`); if (e) { e.classList.add('here'); const q = e.getBoundingClientRect(); if (q.bottom > innerHeight - 110 || q.top < 90) e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } }
    }
    me.raf = requestAnimationFrame(show);
  };
  show();
}
const bookView = () => `<div class="pg gap"><div><h2>Ready to play now</h2><p class="soft" style="margin-top:8px">Christmas songs and classics, with the singing part worked out on guitar. Start with one marked Gentle.</p></div><div class="lib">${[...F.TUNES].sort((a, b) => (b.xmas || 0) - (a.xmas || 0)).map(t => `<button data-act="tune-open" data-id="${t.id}">${esc(t.title)}<small>${t.level}${t.xmas ? ', Christmas' : ''}</small></button>`).join('')}</div></div>`;

const arrows = t => /^[DUdu\s,.|xX·-]+$/.test(t) ? `<span class="arr" aria-label="${esc(t)}">${[...t.toUpperCase()].map(c => c === 'D' ? '↓' : c === 'U' ? '↑' : c === 'X' ? '×' : c === '·' ? '·' : ' ').join('')}</span> <span class="soft">↓ strum down, ↑ strum up</span>` : esc(t);
function songView(s, saved) {
  tabNow = null;
  const names = [...new Set(allChords(s))], style = s.play || 'strum', lvl = s.level || 'standard', own = s.orig?.pattern.length, links = (s.sources || []).filter(x => /^https?:\/\//.test(x.url));
  const patId = s.pat === 'orig' && own ? 'orig' : (F.PATTERNS.find(p => p.id === s.pat) || F.PATTERNS[1]).id, P = F.PATTERNS.find(p => p.id === patId);
  const T = s.tune && F.TUNES.find(t => t.id === s.tune), inKey = !M.mod((s.melody?.k || 0) - (T?.home || 0), 12), tuning = tuningOf(s), other = tuning !== 'Standard' && !TUNE_BY[tuning];
  const more = [];
  if (style !== 'solo' && s.sections.length > 1) more.push(`<label class="drop">Section<select id="part"><option value="all">Whole song</option>${s.sections.map((x, i) => `<option value="${i}" ${String(ui.part) === String(i) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`);
  if (style === 'solo' && s.melody && s.melody.src !== 'you') more.push(drop('d-key', 'Key', KEYS, 'keyset', inKey ? 'home' : 'easy'));
  if (!s.video && (style !== 'solo' || s.melody)) more.push(`<div><p style="font-weight:600">Move the whole song up or down</p><p class="soft">Only if it is too high or low to sing${s.key ? '. It is in ' + esc(s.tune ? s.key : M.transpose(s.key, s.shift || 0)) + ' now' : ''}.</p><div class="act" style="margin-top:10px"><button class="alt" data-act="shift" data-by="-1">Lower</button><button class="alt" data-act="shift" data-by="1">Higher</button></div></div>`);
  return `<div class="pg gap" id="song-view"><div><button class="bare backb" data-act="close-song">${ui.q?.trim() ? '← Back to results' : '← Back'}</button><div class="head"><div><h2>${esc(s.title)}</h2><p class="soft">${esc(s.artist)}</p></div><div class="act">${saved ? `<button data-act="rate" data-id="${esc(s.id)}">Record me playing it</button><button class="alt" data-act="edit">Edit</button>` : `<button data-act="learn">Save to my songs</button>`}</div></div></div>
  ${ui.edit && saved ? editForm(s) : ''}
  <div class="drops">${drop('d-play', 'Style', [...(s.sections.some(x => x.tab?.length) ? VID : []), ...PLAY.filter(([k]) => !s.video || k !== 'solo' || style === 'solo')], 'style', style)}
  ${style === 'solo' ? (s.melody ? drop('d-mode', 'Arrangement', MODES, 'mode', s.mode || 'full') : '') : s.tune || s.video || style === 'tab' ? '' : drop('d-level', 'Chords', CHORDS, 'level', lvl)}
  ${style === 'pick' ? `<div class="drop">Picking pattern<button class="pickb" data-act="pats">${esc(P ? P.name : 'Like the record')}</button></div>` : ''}</div>
  ${s.video && Video.missing(s).length ? `<div class="ready" role="alert"><p><b>This isn’t the whole song.</b> The answer left out: ${esc(Video.missing(s).join(', '))}.</p><div><button data-act="video-again">Get the missing parts</button></div></div>` : ''}
  <div class="ready"><div><b>${s.capo ? 'Capo ' + s.capo : 'No capo'}</b>${s.hint && !s.capo ? `<p class="soft">Capo ${s.hint} may match the record. That’s an estimate, so check by ear. <button class="bare" data-act="use-capo">Use it</button></p>` : ''}</div><div class="tunerow"><span>Tuning: <b>${esc(tuning)}</b></span><button class="${tuning === prefs().tuning && tuning === 'Standard' ? 'alt' : ''}" data-act="tune-to" data-t="${esc(tuning)}">Tune to ${esc(tuning.replace(/ \(.*/, ''))}</button></div>${other && !s.video ? '<p class="soft">The record uses this tuning. The chord shapes below are for standard tuning, so use one or the other.</p>' : ''}${s.orig?.how ? `<p class="soft">${esc(s.orig.how)}</p>` : ''}</div>
  ${style === 'solo' ? '' : `<div><h3>Chords</h3><p class="soft">Tap one to see it on the fretboard.</p><div class="shapes">${names.map(shapeCard).join('')}</div></div>`}
  ${style === 'strum' ? strumBody(s) : styleBody(s)}
  ${s.tip ? `<p><b>Tip:</b> ${esc(s.tip)}</p>` : ''}
  ${more.length ? fold('more', 'More options', `<div class="gap">${more.join('')}</div>`) : ''}
  ${s.video && s.order && style !== 'strum' ? `<p class="soft">Order in the song: ${esc(s.order)}</p>` : ''}
  ${s.video ? `<div class="vbox"><p><b>Something missing or wrong?</b></p><button class="alt" data-act="video-again">Get it from the video again</button></div>` : ''}
  <div class="vbox"><p><b>Keep it or give it to a friend.</b></p><button data-act="music-sheet">Full music sheet (PDF)</button></div>
  ${s.unsure ? `<p><b>The AI wasn’t sure about:</b> ${esc(s.unsure)}</p>` : ''}
  ${s.video ? `<p class="soft">Worked out from ${s.video === 'yes' ? 'your video' : `<a href="https://www.youtube.com/watch?v=${esc(s.video)}" target="_blank" rel="noopener">this video</a>`} by another AI, so check it by ear against the video.</p>` : s.tune ? '' : `<div class="vbox"><p><b>Doesn’t sound like the version you want?</b></p><button class="alt" data-act="video" data-t="${esc(s.title + (s.artist ? ' by ' + s.artist : ''))}">Learn it from a YouTube video</button></div>`}
  ${s.lib ? `<p class="soft">${s.lib === 'mine' ? 'This chart was written by hand' : s.lib === 'chart2' ? 'This chart comes from the <a href="https://www.kaggle.com/datasets/eitanbentora/chords-and-lyrics-dataset" target="_blank" rel="noopener">Chords and Lyrics Dataset</a>, a collection of players’ charts' : 'This chart comes from <a href="https://doi.org/10.48550/arXiv.2410.22046" target="_blank" rel="noopener">Chordonomicon</a>, a collection of players’ charts'}. It has the chord order but not how long each one lasts, so listen to the record for the changes.${s.noBpm ? ' I don’t know this song’s speed either, so set it by ear with the slider.' : ''}</p>` : ''}</div>`;
}
function strumBody(s) {
  tabNow = tabOf(s); let k = 0; const only = s.sections[ui.part] ? +ui.part : -1;
  return `${player(s)}${s.order ? `<p class="soft">Order: ${esc(s.order)}</p>` : ''}${s.strum ? `<div><h3>Strumming pattern</h3><p>${arrows(s.strum.replace(/-/g, s.video ? '·' : '-'))}</p></div>` : ''}${s.sections.map((x, i) => only >= 0 && i !== only ? '' : `<div><h3>${esc(x.name)}</h3><div class="bars">${chordsOf(s, x).map((c, j) => `<button data-act="chord" data-bar="${k++}" data-n="${esc(c)}">${esc(c)}${x.len && x.len[j] !== s.beats ? `<small>${x.len[j]} beat${x.len[j] === 1 ? '' : 's'}</small>` : ''}</button>`).join('')}</div></div>`).join('')}`;
}
const editForm = s => `<form class="gap" data-form="save-song"><div class="fields"><label>Title<input name="title" id="e-title" required value="${esc(s.title)}"></label><label>Artist<input name="artist" id="e-artist" value="${esc(s.artist)}"></label><label>Tempo (bpm)<input name="bpm" id="e-bpm" inputmode="numeric" value="${s.bpm}"></label><label>Beats per chord<input name="beats" id="e-beats" inputmode="numeric" value="${s.beats}"></label><label>Capo fret (0 = none)<input name="capo" id="e-capo" inputmode="numeric" value="${s.capo || 0}"></label></div>
  ${s.sections.map((x, i) => `<label>${esc(x.name)} chords<input name="s${i}" id="e-s${i}" value="${esc(chordsOf({ ...s, shift: 0 }, x).join(' '))}"></label>`).join('')}
  <label>My notes<textarea name="notes" id="e-notes">${esc(s.notes)}</textarea></label><div class="act"><button>Save changes</button><button type="button" class="bare" data-act="drop-song" data-id="${esc(s.id)}">Remove this song</button></div></form>`;
const current = () => ui.song === '*' ? ui.found : data.songs[ui.song];
function patchSong(o) { const s = current(); if (!s) return; if (ui.song === '*') { ui.found = { ...s, ...o }; keep(); } else put('songs', s.id, { ...s, ...o }); }

const plain = c => { const p = M.parse(c); if (!p) return c; const r = c.match(/^[A-G][#b]?/)[0], minor = /^(m|dim)/.test(p.q) && !/^maj/.test(p.q), n = r + (minor ? 'm' : /^(7|9|11|13)/.test(p.q) && !/sus/.test(p.q) ? '7' : ''); return { F: 'Fmaj7', Bm: 'Bm7', B: 'B7' }[n] || n; };
const rich = c => { const p = M.parse(c); if (!p || p.bass !== p.root) return c; return p.q === '' ? c + (['C', 'G', 'D', 'A', 'E', 'F'].includes(c) ? 'add9' : 'maj7') : p.q === 'm' ? c + '7' : p.q === '7' ? c.slice(0, -1) + '9' : p.q === 'm7' ? c.slice(0, -1) + '9' : c; };
const some = (list, fn) => list.map(c => { const n = fn(c); return M.shapes(n).length ? n : c; });
function fromLibrary(i, row, want) {
  const o = Library.at(i), [bpm, beats, secs, e = {}] = row, style = want || (e.s === 'pick' ? 'pick' : 'strum'), book = F.lookup(o.title);
  const s = { title: o.title, artist: o.artist, key: '', capo: e.c || 0, hint: e.h || 0, bpm, beats, strum: '', tip: '', lib: e.m ? 'mine' : e.r === 2 ? 'chart2' : 'chart', noBpm: !!e.u, no: i, sections: secs.map(([name, t]) => { const c = clean(t); return { name, standard: c, easy: some(c, plain), rich: some(c, rich) }; }), orig: { tuning: e.t || 'Standard', pattern: [], how: '' }, level: 'standard', shift: 0, play: style, pat: 'roll' };
  return want === 'solo' && book ? tuneSong(book) : s;
}
let job = 0;
const wants = q => /finger\s?style|solo|melody/i.test(q) ? 'solo' : /finger\s?pick/i.test(q) ? 'pick' : '';
let libFail = false;
const songCount = () => Library.count() ? Math.floor(Library.count() / 1000) + ',000 songs. ' : '';
const openLibrary = () => Library.load().then(() => { libFail = false; const n = $('#lib-n'); if (n) n.textContent = songCount(); showFound(); }).catch(() => { libFail = true; showFound(); });
function resultsView() {
  const q = ui.q.trim(), R = Library.search(q), low = q.toLowerCase(), hit = F.lookup(q), book = F.TUNES.filter(t => t === hit || (low.length > 3 && t.title.toLowerCase().includes(low)));
  const row = o => `<button data-act="choose" data-i="${o.i}">${esc(o.title)}<small>${esc([o.artist, o.year].filter(Boolean).join(', '))}</small></button>`;
  const ready = book.length ? `<div><h3>Full fingerstyle arrangement</h3><div class="lib" style="margin-top:12px">${book.map(t => `<button data-act="tune-open" data-id="${t.id}">${esc(t.title)}<small>${esc(t.level)}</small></button>`).join('')}</div></div>` : '';
  if (!R) return `<div class="pg gap">${ready}<p>${libFail ? 'The song list did not load. Check your connection. <button class="bare" data-act="reload-lib">Try again</button>' : 'Loading the songs…'}</p></div>`;
  return `<div class="pg gap">${wants(q) === 'solo' ? ready : ''}${R.items.length ? `${R.guess ? `<p>Nothing under “${esc(q)}”. These are the closest names.</p>` : ''}<div class="lib">${R.items.map(row).join('')}</div>` : `<div><h3>I don’t have “${esc(q)}” yet</h3><p style="margin-top:8px">Find a YouTube video that plays it the way you like, and I’ll turn it into chords, tab and playback.</p></div><div><button data-act="video" data-t="${esc(q)}">Get it from a video</button></div>`}${wants(q) === 'solo' ? '' : ready}
  ${R.more.length ? `<div><h3>More by ${esc(R.artist)}</h3><div class="lib" style="margin-top:12px">${R.more.map(row).join('')}</div></div>` : ''}${R.items.length ? `<div class="vbox"><p><b>Not the one?</b></p><button class="alt" data-act="video" data-t="${esc(q)}">Get “${esc(q)}” from a YouTube video</button></div>` : ''}</div>`;
}
function showFound() { const e = $('#found'); if (e && ui.view === 'songbook' && !current()) e.innerHTML = ui.q?.trim() ? resultsView() : bookView(); }
async function chooseSong(b) {
  const i = +b.dataset.i, me = ++job; b.classList.add('busy');
  try { const row = await Library.song(i); if (me !== job) return; Object.assign(ui, { found: fromLibrary(i, row, wants(ui.q || '')), song: '*', part: 'all', edit: false }); keep(); render(); scrollTo(0, 0); }
  catch { b.classList.remove('busy'); if (me === job) say('That song did not load. Check your connection and tap it again.'); }
}
function openPats() {
  const d = $('#sheet'), s = current(), on = s.pat || 'roll'; stopTab();
  d.innerHTML = `<div class="head"><h2 id="sheet-t">Picking pattern</h2><button class="alt" data-act="chord-close">Close</button></div><div class="pats">${F.PATTERNS.map(p => `<div class="patrow ${p.id === on ? 'on' : ''}"><button class="patn" data-act="pat" data-k="${p.id}">${esc(p.name)}</button><button class="alt infob" data-act="pat-info" data-k="${p.id}" aria-label="What is ${esc(p.name)}?" aria-expanded="false">i</button><div class="patx" id="px-${p.id}" hidden></div></div>`).join('')}</div>`;
  if (!d.open) { d.showModal ? d.showModal() : d.setAttribute('open', ''); }
}
function patInfo(b) {
  const id = b.dataset.k, e = $('#px-' + id), P = F.PATTERNS.find(p => p.id === id), open = e.hidden; document.querySelectorAll('.patx').forEach(x => { x.hidden = true; x.innerHTML = ''; }); document.querySelectorAll('.infob').forEach(x => x.setAttribute('aria-expanded', 'false')); if (!open) return;
  b.setAttribute('aria-expanded', 'true'); e.hidden = false; e.innerHTML = `<p>${esc(P.tip)}</p>${tabView(F.pick(['G'], 4, id)).replace(/id="tab"/, '').replace(/data-(bar|act|n)="[^"]*"/g, '')}<p class="soft">Shown on a G chord. p is thumb, i index, m middle, a ring.</p><div><button data-act="pat-hear" data-k="${id}">Hear it</button></div>`;
}
function openTune(t, play = 'solo') { job++; ui.found = { ...tuneSong(t), play, pat: 'slow', mode: 'tune' }; ui.song = '*'; ui.edit = false; ui.part = 'all'; keep(); render(); scrollTo(0, 0); }
/* ---------- a song from a video, with another AI doing the watching ---------- */
function openVideo(b) {
  if (b?.dataset) { ui.again = null; if (b.dataset.t) (ui.fields ||= {})['v-title'] = b.dataset.t; keep(); } stopTab(); const d = $('#sheet');
  d.innerHTML = `<div class="head"><h2 id="sheet-t">Learn it from a video</h2><button class="alt" data-act="chord-close">Close</button></div>
  <ol class="vsteps"><li><div class="gap"><p><b>Paste the YouTube link here.</b> It must be a public video. A lesson, or one with tab on screen, works best.</p><label>YouTube link<input id="v-link" data-keep type="url" inputmode="url" autocomplete="off" placeholder="https://youtu.be/…" value="${esc(f('v-link'))}"></label><label>Song<input id="v-title" data-keep autocomplete="off" maxlength="160" value="${esc(f('v-title'))}"></label></div></li>
  <li><div class="gap"><p><b>Copy the prompt.</b> Your link is already in it.</p><div><button data-act="v-copy">Copy the prompt</button></div></div></li>
  <li><div class="gap"><p><b>Paste it into Gemini and send it.</b></p><div><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">Open Gemini</a></div></div></li>
  <li><div class="gap"><p><b>Bring the answer back.</b> Copy Gemini’s whole answer first.</p><div><button data-act="v-paste">Paste the answer</button></div><label>Or paste it here<textarea id="v-text" rows="3" spellcheck="false" autocapitalize="off"></textarea></label><p id="v-err" role="alert"></p><div><button class="alt" data-act="v-make">Make the song</button></div></div></li></ol>`;
  if (!d.open) { d.showModal ? d.showModal() : d.setAttribute('open', ''); }
}
async function copyOut(b, text, label) {
  vErr(''); let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { const t = document.createElement('textarea'); t.value = text; $('#sheet').append(t); t.select(); try { ok = document.execCommand('copy'); } catch {} t.remove(); }
  if (ok) { b.textContent = 'Copied'; setTimeout(() => b.isConnected && (b.textContent = label), 2500); } else { $('#v-text').value = text; vErr('Your phone blocked copying, so I put it in the box below. Select it all and copy it.'); }
}
function copyPrompt(b) { const id = Video.idOf($('#v-link').value.trim()); if (!id) { $('#v-link').focus(); return vErr('Paste the YouTube link first, at step 1.'); } copyOut(b, ui.again?.names.length ? Video.more('https://www.youtube.com/watch?v=' + id, $('#v-title').value.trim(), ui.again.names) : Video.prompt('https://www.youtube.com/watch?v=' + id, $('#v-title').value.trim()), 'Copy the prompt'); }
const vErr = t => { const e = $('#v-err'); if (e) { e.textContent = t; if (t) e.scrollIntoView({ block: 'center' }); } };
async function pasteVideo() { let t = ''; try { t = await navigator.clipboard.readText(); } catch {} if (!t.trim()) { $('#v-text').focus(); return vErr('Your phone didn’t let me read it. Hold your finger on the box, choose Paste, then press Make the song.'); } $('#v-text').value = t; makeVideo(); }
function makeVideo() {
  const text = $('#v-text').value; if (/^Watch and listen to this guitar video/.test(text.trim())) return vErr('That is the prompt, not the answer. Send it to Gemini first, then copy what it replies.');
  const r = Video.read(text, $('#v-link').value, TUNINGS); if (r.error) return vErr(r.error);
  const old = songs().find(x => x.id === ui.again?.id) || songs().find(x => r.song.video !== 'yes' && x.video === r.song.video);
  const s = { ...r.song, midi: TUNINGS[r.song.orig.tuning], id: old?.id || uid(), created: old?.created || Date.now(), status: old?.status || 'Learning', notes: old?.notes || '' }; ui.again = null;
  ACT['chord-close'](); ['v-link', 'v-title'].forEach(k => delete ui.fields?.[k]); put('songs', s.id, s); Object.assign(ui, { song: s.id, found: null, part: 'all', edit: false, shape: {} }); go('songbook');
  const gone = Video.missing(s);
  say(gone.length ? 'Saved, but the answer left out: ' + gone.join(', ') + '. Tap “Get the missing parts”.' : r.bad.length ? 'Saved, but I left out chords I could not read: ' + r.bad.slice(0, 5).join(', ') + '.' : 'Saved to your songs. Press Listen and compare it with the video.');
}
/* ---------- the whole song as a PDF ---------- */
function sheetSpec(s) {
  const style = s.play || 'strum', was = ui.part, part = i => { ui.part = i; try { return tabOf(s); } finally { ui.part = was; } };
  const beats = (x, j) => { const n = x.len?.[j]; return n && n !== s.beats ? n + (n === 1 ? ' beat' : ' beats') : ''; };
  let sections;
  if (style === 'solo' && s.melody) sections = [{ name: 'Fingerstyle arrangement', tab: part('all') }];
  else sections = s.sections.map((x, i) => style === 'pick' || style === 'tab' ? { name: x.name, tab: part(String(i)) } : { name: x.name, chords: chordsOf(s, x).map((name, j) => ({ name, beats: beats(x, j) })) });
  // In tab view the first label repeats the section's name, so only keep what it adds.
  sections.forEach(x => { if (x.tab?.bars[0]?.sec) x.name = x.tab.bars[0].sec; });
  const chords = style === 'solo' ? [] : [...new Set(allChords(s))].map(name => { const all = shapesOf(name); return { name, fr: all[(ui.shape[name] || 0) % (all.length || 1)] }; }).filter(c => c.fr);
  const own = s.strum ? [...s.strum.toUpperCase()].map(c => c === 'D' ? '↓' : c === 'U' ? '↑' : c === 'X' ? '×' : '·').join('  ') : '';
  return {
    title: s.title, artist: s.artist || '',
    facts: [s.capo ? 'Capo on fret ' + s.capo : 'No capo', 'Tuning: ' + tuningOf(s), s.noBpm ? '' : Math.round(s.bpm) + ' beats a minute', s.beats + ' beats a bar', { strum: 'Strumming', pick: 'Fingerpicking', solo: 'Fingerstyle', tab: 'As in the video' }[style]].filter(Boolean),
    notes: [s.order ? 'Order: ' + s.order : '', s.orig?.how || '', s.notes ? 'My notes: ' + s.notes : '', s.video && Video.missing(s).length ? 'Not the whole song. Missing: ' + Video.missing(s).join(', ') + '.' : '', s.unsure ? 'Check by ear: ' + s.unsure : ''].filter(Boolean),
    chords, sections,
    pattern: style === 'strum' ? { label: 'Strumming pattern', text: own || (s.beats === 4 && s.bpm <= 145 ? '↓   ↓ ↑   ↑ ↓ ↑   (a suggested pattern)' : 'Strum down on each beat (a suggestion).') } : null,
    foot: [style === 'solo' ? 'Read the tab from the thinnest string at the top.' : 'In the chord boxes the thickest string is on the left. × means don’t play it, o means play it open. In tab the thinnest string is the top line.',
      s.video ? 'Worked out from a video by an AI. Check it by ear.' : s.lib === 'mine' ? 'Chart written by hand.' : s.lib === 'chart2' ? 'Chart from the Chords and Lyrics Dataset (Eitan Bentora).' : s.lib ? 'Chart from Chordonomicon (CC BY-NC 4.0, non-commercial use).' : '', 'Made with Rosette.'].filter(Boolean)
  };
}
let pdfFile = null, pdfUrl = '';
async function openSheet() {
  const s = current(), d = $('#sheet'); if (!s) return; stopTab();
  d.innerHTML = `<div class="head"><h2 id="sheet-t">Music sheet</h2><button class="alt" data-act="chord-close">Close</button></div><p id="pdf-wait">Writing it out…</p>`;
  if (!d.open) { d.showModal ? d.showModal() : d.setAttribute('open', ''); }
  try {
    await Promise.race([Promise.all([document.fonts.load('32px Marcellus'), document.fonts.load('22px Figtree')]), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
    await new Promise(r => setTimeout(r, 30));
    const pages = Sheet.pages(sheetSpec(s)), blob = Sheet.pdf(pages), name = (s.title + (s.artist ? ' - ' + s.artist : '')).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 90) + '.pdf';
    pdfFile = new File([blob], name, { type: 'application/pdf' }); if (pdfUrl) URL.revokeObjectURL(pdfUrl); pdfUrl = URL.createObjectURL(blob);
    if (!$('#pdf-wait')) return;
    const share = !!navigator.canShare?.({ files: [pdfFile] });
    $('#pdf-wait').outerHTML = `<div class="gap"><p>${pages.length} page${pages.length === 1 ? '' : 's'}, in the style you have chosen.</p><div class="act">${share ? '<button data-act="pdf-share">Save or send</button>' : ''}<a class="btn${share ? ' alt' : ''}" href="${pdfUrl}" download="${esc(name)}">Download PDF</a></div>${share ? '<p class="soft">Tap <b>Save or send</b>, then <b>Save to Files</b> to keep it, or pick a friend.</p>' : ''}<div class="pgs">${pages.slice(0, 3).map((c, i) => `<img alt="Page ${i + 1}" src="${c.toDataURL('image/jpeg', .6)}">`).join('')}</div></div>`;
  } catch { const w = $('#pdf-wait'); if (w) w.textContent = 'I couldn’t make the sheet on this phone. Close this and try once more.'; }
}
async function sharePdf() { try { await navigator.share({ files: [pdfFile] }); } catch (e) { if (e.name !== 'AbortError') say('Your phone would not share it. Use Download PDF instead.'); } }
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
  <form class="find" data-form="add-min"><label>Practised away from the app?<input id="add-min" inputmode="numeric" placeholder="Minutes today" required></label><button style="align-self:end">Add</button></form>${store === 'local' ? syncBox() : ''}</div></div></div>`;
}

/* ---------- tuner ---------- */
const tun = { on: false, lock: -1, done: new Set(), hold: 0, quiet: 0, raf: 0, last: 0 };
const nn = m => (['Half step down', 'Whole step down'].includes(prefs().tuning) ? M.FLAT : M.SHARP)[m % 12];
const PEGS = [[.156,.6111],[.148,.4402],[.14,.2692],[.86,.2692],[.852,.4402],[.844,.6111]];
function headstock() {
  const t = TUNINGS[prefs().tuning] || TUNINGS.Standard;
  return `<svg viewBox="60 60 870 1040" preserveAspectRatio="xMidYMax meet" aria-label="Headstock. Tap a peg to tune that string only."><image href="headstock.webp" width="990" height="1100"/>` + PEGS.map(([x, y], i) => `<g class="peg" data-peg="${i}" tabindex="0" role="button" aria-label="${nn(t[i])} string"><circle cx="${x * 990}" cy="${y * 1100}" r="92" fill="transparent"/><rect class="k" x="${x * 990 - 54}" y="${y * 1100 - 74}" width="108" height="148" rx="42"/><text x="${x * 990}" y="${y * 1100 + 19}" text-anchor="middle" font-family="Marcellus,Georgia,serif" font-size="${nn(t[i]).length > 1 ? 44 : 56}" font-weight="700" fill="#120e0d">${nn(t[i])}</text></g>`).join('') + '</svg>';
}
const arc = (r, a, b) => { const p = d => `${200 + r * Math.sin(d * Math.PI / 180)} ${214 - r * Math.cos(d * Math.PI / 180)}`; return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`; };
const gauge = () => `<svg viewBox="0 14 400 236" aria-hidden="true"><path d="${arc(186, -66, 66)}" fill="none" stroke="#ffffff1c" stroke-width="3"/><path d="${arc(186, -10, 10)}" class="zone" fill="none" stroke-width="13"/>${Array.from({ length: 21 }, (_, i) => { const a = (i - 10) * 6.6, L = i % 5 ? 9 : 18; return `<path d="M200 ${40}v${L}" stroke="${i % 5 ? '#6f6761' : '#e2d8c8'}" stroke-width="2" transform="rotate(${a} 200 214)"/>`; }).join('')}<g class="needle" id="needle"><path d="M197 128L200 26 203 128Z"/></g></svg>`;
function vTuner() {
  songs().forEach(tuningOf);
  const p = prefs();
  return `<div class="pg tuner">${headstock()}<div class="read"><h2>${p.tuning === 'Standard' ? 'Tuner' : 'Tune to ' + esc(p.tuning.replace(/ \(.*/, ''))}</h2><p class="soft" style="margin-top:6px"><b style="color:var(--ink)">${esc(p.tuning.replace(/ \(.*/, ''))}</b> &nbsp;${(TUNINGS[p.tuning] || TUNINGS.Standard).map(nn).join(' ')}</p>${ui.back && (ui.back === '*' ? ui.found : data.songs[ui.back]) ? `<button class="bare" data-act="back-song">← Back to ${esc((ui.back === '*' ? ui.found : data.songs[ui.back]).title)}</button>` : ''}<div class="meterbox" id="dial"><span class="glow" aria-hidden="true"></span>${gauge()}<div class="note" id="tn">–</div><span class="tick" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></span></div><div class="act" style="justify-content:space-between"><span class="soft">Too low</span><span id="tc" class="soft"></span><span class="soft">Too high</span></div><p class="tell" id="tell">Press start, then pluck any string.</p>
  <div class="act" style="justify-content:center"><button data-act="tune">Start tuner</button><button class="alt" data-act="auto" id="auto">Finds the string for you</button></div>
  ${fold('tun', 'Change tuning', `<div class="fields" style="grid-template-columns:repeat(2,minmax(0,1fr));text-align:left"><label>Tuning<select id="tuning">${Object.keys(TUNINGS).map(k => `<option ${k === p.tuning ? 'selected' : ''}>${k}</option>`).join('')}</select></label><label>Concert A (Hz)<input id="a4" inputmode="numeric" value="${p.a4}"></label></div>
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
  tun.buf = new Float32Array(4096); tun.done.clear(); tun.tr = M.tracker(); tun.seen = tun.hold = 0; tun.i = -1; pegs();
  $('[data-act=tune]').textContent = 'Stop tuner'; $('#tell').textContent = 'Listening. Pluck one string.'; tick();
}
function stopTuner() {
  tun.on = false; cancelAnimationFrame(tun.raf); tun.stream?.getTracks().forEach(t => t.stop()); tun.src?.disconnect(); tun.stream = tun.src = null;
  const b = $('[data-act=tune]'); if (b) { b.textContent = 'Start tuner'; $('#tell').textContent = 'Press start, then pluck any string.'; }
}
// The needle spreads out near the middle, so the last few cents are easy to see.
const lean = c => Math.sign(c) * 66 * (1 - Math.exp(-Math.abs(c) / 24));
const tint = c => { const k = Math.min(1, Math.max(0, Math.abs(c) - 4) / 36); return `hsl(${Math.round(142 - 122 * Math.sqrt(k))} ${Math.round(70 + 10 * k)}% ${Math.round(58 + 4 * k)}%)`; };
function chime() { const at = ac.currentTime; [[1318.5, 0], [1975.5, .09]].forEach(([hz, d]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0, at + d); g.gain.linearRampToValueAtTime(.16, at + d + .012); g.gain.exponentialRampToValueAtTime(.001, at + d + .5); o.connect(g).connect(bus); o.start(at + d); o.stop(at + d + .55); }); try { navigator.vibrate?.([35, 40, 60]); } catch {} }
function tick() {
  if (!tun.on) return; tun.raf = requestAnimationFrame(tick); const now = performance.now();
  if (now - tun.last < 45) return; tun.last = now; if (now < (tun.mute || 0)) return;
  tun.an.getFloatTimeDomainData(tun.buf);
  const P = prefs(), t = TUNINGS[P.tuning] || TUNINGS.Standard, dial = $('#dial'), q = tun.tr.feed(M.pitch(tun.buf, ac.sampleRate), t, P.a4, tun.lock);
  if (!q) { if (tun.seen && now - tun.seen > 1500) { tun.seen = 0; tun.hold = 0; dial.classList.remove('live', 'in'); if (tun.done.size < 6) { const n = t.findIndex((_, i) => !tun.done.has(i)); $('#tell').textContent = tun.lock >= 0 ? 'Pluck the ' + nn(t[tun.lock]) + ' string.' : tun.done.size ? 'Next, the ' + nn(t[n]) + ' string.' : 'Listening. Pluck one string.'; } } return; }
  const { i, cents: c } = q, was = tun.done.has(i), ok = Math.abs(c) <= (tun.hold ? 6 : 4), r = Math.round(c); tun.seen = now;
  if (tun.i !== i) { tun.i = i; tun.hold = 0; } tun.hold = ok ? tun.hold || now : 0;
  if (Math.abs(c) > 12) tun.done.delete(i);
  $('#tn').innerHTML = nn(t[i]) + `<small>${Math.floor(t[i] / 12) - 1}</small>`; $('#tc').textContent = (r > 0 ? '+' : '') + r + ' cents';
  $('#needle').style.transform = `rotate(${lean(c)}deg)`; dial.style.setProperty('--c', tint(c)); dial.style.setProperty('--g', Math.max(0, 1 - Math.abs(c) / 45).toFixed(2)); dial.classList.add('live'); dial.classList.toggle('in', ok);
  const got = !was && tun.hold && now - tun.hold > 420;
  if (got) { tun.done.add(i); dial.classList.remove('pop'); dial.getBoundingClientRect(); dial.classList.add('pop'); chime(); tun.mute = now + 650; tun.tr.reset(); }
  $('#tell').textContent = tun.done.size === 6 && ok ? 'All six are in tune.' : tun.done.has(i) && Math.abs(c) <= 12 ? 'In tune. Stop there.' : ok ? 'Nearly. Hold it there…' : c < 0 ? (c < -60 ? 'Far too low. Tighten it slowly.' : c < -15 ? 'Too low. Tighten it.' : 'Almost. Tighten a hair.') : c > 60 ? 'Far too high. Loosen it slowly.' : c > 15 ? 'Too high. Loosen it.' : 'Almost. Loosen a hair.';
  pegs(i);
}
function pickPeg(i) { tun.lock = i; tun.tr?.reset(); tun.mute = performance.now() + 1500; play((TUNINGS[prefs().tuning] || TUNINGS.Standard)[i], 0, .8, prefs().a4); pegs(i); $('#tell').textContent = 'That is your ' + nn((TUNINGS[prefs().tuning] || TUNINGS.Standard)[i]) + '. Match it.'; }

/* ---------- chords view ---------- */
function vSongbook() {
  const s = current();
  if (s) return songView(s, ui.song !== '*');
  if (!Library.ready() && !libFail) openLibrary();
  return `<div class="pg gap"><h2>Find a song</h2><form class="find" data-form="find"><input id="q" type="search" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" maxlength="120" aria-label="Song or artist" placeholder="Song or artist" value="${esc(ui.q || '')}"><button>Search</button></form><p class="soft"><span id="lib-n">${songCount()}</span>Results appear as you type. You can also search a chord, like F#m7.</p><button class="alt" data-act="video" data-t="">Learn a song from a YouTube video</button></div>
  <div id="found">${ui.q?.trim() ? resultsView() : bookView()}</div>
  <div class="pg">${fold('manual', 'Type a song in by hand', `<form class="gap" data-form="manual"><div class="fields"><label>Title<input id="m-title" data-keep required maxlength="120" value="${esc(f('m-title'))}"></label><label>Artist<input id="m-artist" data-keep maxlength="120" value="${esc(f('m-artist'))}"></label><label>Speed in beats per minute<input id="m-bpm" data-keep inputmode="numeric" placeholder="90" value="${esc(f('m-bpm'))}"></label></div><label>Chords, one per bar<input id="m-chords" data-keep required placeholder="G D Em C" value="${esc(f('m-chords'))}"></label><div><button>Add song</button></div></form>`)}</div>`;
}

/* ---------- record and rate ---------- */
let take = null, result = null;
function gridOf(s, sec) {
  const c = allChords(s, sec), L = lensOf(s, sec); if (!L) return { chords: c, beats: s.beats };
  const unit = [4, 3, 2, 1].find(u => L.every(x => x % u === 0 || x < 1)) || 1; return { chords: c.flatMap((n, i) => Array(Math.max(1, Math.round(L[i] / unit))).fill(n)), beats: unit };
}
const planFor = s => { const r = ui.rec, { chords: base, beats } = gridOf(s, r.sec), bpm = num(r.bpm, s.bpm, 40, 220), sec = 60 / bpm * beats, n = Math.max(1, Math.min(base.length * r.loops, Math.floor(90 / sec))); return { chords: Array.from({ length: n }, (_, i) => base[i % base.length]), beats, bpm }; };
const PARTS = [['chords', 'Right chords'], ['timing', 'Timing'], ['changes', 'Chord changes'], ['clean', 'Clean ringing']];
const tempoText = (b, of) => `Speed: ${b} beats a minute${b < of ? ', slower than the song' : b > of ? ', faster than the song' : ', same as the song'}`;
function vRecord() {
  const list = songs(), r = ui.rec, s = data.songs[r.song] || list[0];
  if (!s) return `<div class="pg gap"><h2>Record yourself</h2><p>${store === 'loading' ? 'Loading your songs…' : 'Add a song first, so I know which chords to listen for.'}</p><div><button data-go="songbook">Find a song</button></div></div>`;
  if (r.song !== s.id) { r.song = s.id; r.sec = 'all'; r.bpm = 0; }
  if (r.sec !== 'all' && !s.sections[r.sec]) r.sec = 'all';
  if (!allChords(s, r.sec).length) { const any = list.find(x => allChords(x).length); if (r.sec !== 'all' && allChords(s).length) r.sec = 'all'; else return `<div class="pg gap"><h2>Record yourself</h2><p>“${esc(s.title)}” has only tab, with no chords for me to listen for.</p>${any ? `<label class="drop">Which song?<select id="r-song">${list.map(x => `<option value="${esc(x.id)}" ${x.id === s.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}</select></label>` : ''}<div><button data-go="songbook">Find a song</button></div></div>`; }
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
  <div><h3>Coach’s notes</h3><p class="coach">${esc(coachOn(g))}</p></div>
  <p class="soft">The score is measured from your sound: chords 45%, timing 25%, changes 15%, clean ringing 15%. It judges strummed chords, not solos or singing, and plain and coloured versions of a chord (G and Gmaj7) can be hard to tell apart.</p></div>`;
}
// The coach reads the measurements: what held up, what cost the most, one drill for it.
function coachOn(g) {
  const seen = PARTS.map(([k]) => [k, g.parts[k]]).filter(x => x[1] !== null).sort((a, b) => a[1] - b[1]), [low, n] = seen[0] || [], [top, t] = seen[seen.length - 1] || [], slow = Math.max(40, Math.round(g.bpm * .75 / 5) * 5);
  if (!low) return '';
  const good = { chords: 'You are fretting the right chords', timing: 'Your timing is steady', changes: 'Your changes arrive on time', clean: 'Your chords ring clearly' }[top], names = g.slots.map(s => s.chord), bad = g.slots.map((s, i) => [s, i]).filter(([s]) => s.ok < .75).map(([, i]) => i), i = bad.length ? bad[0] : 0, a = names[Math.max(0, i - 1)], b = names[i] !== a ? names[i] : names.find(x => x !== a) || a, m = g.missing[0];
  const lead = t >= 70 ? good + '. ' : '';
  if (n >= 90) return lead + `Nothing needs rescuing here. Take it up by 5 to ${g.bpm + 5} beats a minute and keep the same score.`;
  return lead + { chords: `Accuracy cost you most, and it first slipped at ${names[i]}. For five minutes, play ${a}, then ${b}, four slow strums each at ${slow} beats a minute. Pick each string once after every change to check it sounds.`, timing: `Timing cost you most: ${g.ms} ms from the beat on average${Math.abs(g.drift) > 25 ? g.drift < 0 ? ', and you sped up' : ', and you slowed down' : ''}. For five minutes, mute the strings and strum with the clicks at ${slow}, then add the chords back.`, changes: `The changes cost you most. For five minutes, switch between ${a} and ${b} once a bar at ${slow}, and let go of the old chord a touch early so the new one lands on beat one.`, clean: `Ringing cost you most${m ? `, mainly the ${m.note} in ${m.chord}` : ''}. For five minutes, hold ${m ? m.chord : b}, pick one string at a time, and move each finger closer to the fret until every string rings.` }[low];
}
const drawResult = () => { const r = $('#result'); if (r && result) { r.innerHTML = resultView(); } };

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
  result = null; render(); $('#result').innerHTML = '<div class="pg"><h2>Listening back…</h2></div>'; $('#result').scrollIntoView({ block: 'center' });
  setTimeout(() => {
    let g; try {
      // Judge what a capo or a lowered tuning really sounds like, then name the chords by the shapes being held.
      const S = data.songs[ui.rec.song], cap = (S?.capo || 0) + (TUNE_BY[tuningOf(S)] || [0])[0], back = n => n && M.parse(n) ? M.transpose(n, -cap) : n;
      g = M.grade(pcm, sr, cap ? { ...plan, chords: plan.chords.map(c => M.transpose(c, cap)) } : plan);
      if (cap && !g.error) { g.slots.forEach((x, i) => { x.chord = plan.chords[i] || back(x.chord); x.heard = back(x.heard); }); g.missing.forEach(m => { m.chord = back(m.chord); m.note = back(m.note); }); }
    } catch { g = { error: 'odd' }; }
    if (g.error) { $('#result').innerHTML = `<div class="pg gap"><h2>I couldn’t score that one</h2><p>${{ quiet: 'The microphone barely picked anything up. Move closer, about a foot from the soundhole.', few: 'I heard too few strums to judge. Move closer to the microphone and strum a little firmer.', short: 'That was too short. Play at least two chords.' }[g.error] || 'Something went wrong reading the recording.'} Nothing was saved.</p></div>`; return; }
    result = { g, song, url: wav(pcm, sr) };
    put('takes', uid(), { song, at: Date.now(), score: g.score, parts: g.parts, bpm: g.bpm });
    render(); $('#result').scrollIntoView({ block: 'start' });
  }, 60);
}
async function upload(file) {
  if (!file) return; const s = data.songs[ui.rec.song], c = audio();
  try { const b = await c.decodeAudioData(await file.arrayBuffer()), n = Math.min(b.length, 120 * b.sampleRate), x = new Float32Array(n); for (let k = 0; k < b.numberOfChannels; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) x[i] += d[i] / b.numberOfChannels; } gradeTake(x, b.sampleRate, { ...gridOf(s, ui.rec.sec), bpm: num(ui.rec.bpm, s.bpm, 40, 220), fixed: false }, s.id); }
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
  if (ui.view === 'tuner') pegs();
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
  open(b) { ui.song = b.dataset.id; ui.edit = false; ui.part = 'all'; go('songbook', false); $('#song-view')?.scrollIntoView({ block: 'start' }); },
  rate(b) { ui.rec = { ...ui.rec, song: b.dataset.id, sec: 'all', bpm: 0 }; go('record'); },
  hear(b) { const all = shapesOf(b.dataset.n), s = here(); if (!all.length) return; const open = s?.video ? TUNINGS[tuningOf(s)] : null, up = s ? (s.capo || 0) + (open ? 0 : (TUNE_BY[tuningOf(s)] || [0])[0]) : 0; strum(all[(ui.shape[b.dataset.n] || 0) % all.length], lowOf(), (open || M.OPEN.map((m, i) => m + (i ? 0 : lowOf()))).map(m => m + up)); },
  level(b) { patchSong({ level: b.dataset.k }); render(); },
  shift(b) {
    const S = current(), by = +b.dataset.by;
    if (S.tune) { const k = S.melody.k + by, t = tuneSong(F.TUNES.find(x => x.id === S.tune), k); if (readTune(t.melody, t).notes.some(n => n.m < 45 || n.m > 81)) return say('That is as far as this tune will comfortably go.'); patchSong({ melody: t.melody, sections: t.sections, key: t.key }); return render(); }
    if (S.play === 'solo') { if (S.melody) { patchSong({ melody: { ...S.melody, k: (S.melody.k || 0) + by } }); render(); } return; }
    const s = current(), n = (s.shift || 0) + +b.dataset.by; patchSong({ shift: n > 6 ? n - 12 : n < -5 ? n + 12 : n }); render(); },
  chord(b) { if (!take) openChord(b.dataset.n); }, 'chord-close'() { $('#sheet').close?.(); $('#sheet').removeAttribute('open'); },
  'chord-next'(b) { const n = b.dataset.n; ui.shape[n] = (ui.shape[n] || 0) + 1; keep(); openChord(n); ACT.hear(b); if (!tp) render(); },
  choose: chooseSong, 'reload-lib'() { libFail = false; showFound(); openLibrary(); },
  'music-sheet': openSheet, 'pdf-share': sharePdf,
  video: openVideo, 'video-again'() {
    const s = current(); (ui.fields ||= {})['v-title'] = s.title + (s.artist ? ' by ' + s.artist : ''); ui.fields['v-link'] = s.video && s.video !== 'yes' ? 'https://youtu.be/' + s.video : ''; ui.again = { id: s.id, names: Video.missing(s) }; keep(); openVideo();
  }, 'v-copy': copyPrompt, 'v-paste': pasteVideo, 'v-make': makeVideo,
  pats: openPats, 'pat-info': patInfo, 'pat-hear'(b) { const a = F.pick(['G'], 4, b.dataset.k); audio(); a.notes.forEach(n => play(M.OPEN[n.s] + n.f, .1 + n.t * .6, n.v === 'b' ? .42 : .3)); },
  'use-capo'() { patchSong({ capo: current().hint }); render(); },
  'tune-to'(b) { setPref({ tuning: b.dataset.t }); tun.lock = -1; tun.done.clear(); ui.back = ui.song; go('tuner'); startTuner(); },
  'back-song'() { ui.song = ui.back; ui.back = ''; go('songbook'); },
  style(b) { patchSong({ play: b.dataset.k }); render(); }, pat(b) { patchSong({ pat: b.dataset.k }); ACT['chord-close'](); render(); }, mode(b) { patchSong({ mode: b.dataset.k }); render(); },
  keyset(b) {
    const s = current(), t = F.TUNES.find(x => x.id === s.tune), g = t ? F.read(t.m, t.meter) : F.read(s.melody.text, s.melody.meter, allChords({ ...s, shift: 0 }), s.beats), k = b.dataset.k === 'easy' ? F.fit(g) : F.fit(g, t?.home || 0);
    if (t) { const n = tuneSong(t, k); patchSong({ melody: n.melody, sections: n.sections, key: n.key }); } else patchSong({ melody: { ...s.melody, k } });
    render();
  },
  'tab-play'() { tp ? stopTab() : playTab(); }, 'tune-open'(b) { openTune(F.TUNES.find(t => t.id === b.dataset.id)); },
  learn() { const s = { ...ui.found, id: uid(), created: Date.now(), status: 'Learning', notes: '' }; put('songs', s.id, s); ui.song = s.id; ui.found = null; ui.part = 'all'; keep(); say('Saved. It is on your Practice page now.'); render(); },
  edit() { ui.edit = !ui.edit; render(); },
  'close-song'() { ui.song = ''; ui.found = null; ui.edit = false; keep(); render(); scrollTo(0, 0); },
  'drop-song'(b) { if (b.dataset.sure) { ACT['close-song'](); put('songs', b.dataset.id, null); say('Removed. Your practice minutes are kept.'); render(); } else { b.dataset.sure = 1; b.textContent = 'Press again to remove it for good'; } },
  async 'sync-out'() { AppSync.signOut(); render(); say('Signed out. Your songs stay on this phone.'); },
  'drop-session'(b) { if (b.dataset.sure) { put('sessions', b.dataset.id, null); render(); } else { b.dataset.sure = 1; b.textContent = 'Sure?'; } },
  tune: startTuner, auto() { tun.lock = -1; tun.tr?.reset(); pegs(); }, rec: record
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
  find() { const q = $('#q').value.trim(); if (!q) return; document.activeElement.blur(); if (M.parse(q)) return openChord(M.parse(q).name); ui.q = q; keep(); showFound(); },
  'own-tune'() {
    const s = current(), text = $('#own-t').value.trim(), meter = +$('#own-m').value, g = F.read(text, meter);
    if (g.bad.length) return say('I could not read: ' + g.bad.slice(0, 4).join(', ') + '. Use 6-3 for string and fret, or a note like E4.'); if (!g.notes.length) return say('Write at least one note first.');
    const low = g.notes.some(n => n.pos && n.pos.s < 2); patchSong({ melody: { text, meter, k: 0, src: 'you' }, mode: low ? 'tune' : s.mode || 'full' }); delete ui.fields?.['own-t']; if (ui.open) ui.open.own = false; keep(); render(); say(g.odd ? 'Done. Some bars do not add up to ' + meter + ' beats, so I moved the bar lines.' : 'Your tab is ready.');
  },
  manual() { const c = clean($('#m-chords').value); if (!c.length) return say('I could not read any chords there. Try something like G D Em C.'); const s = { id: uid(), title: $('#m-title').value.trim(), artist: $('#m-artist').value.trim(), key: '', capo: 0, bpm: num($('#m-bpm').value, 90, 40, 220), beats: 4, strum: '', tip: '', sections: [{ name: 'Song', easy: [], standard: c, rich: [] }], level: 'standard', shift: 0, status: 'Learning', notes: '', created: Date.now() }; ['m-title', 'm-artist', 'm-bpm', 'm-chords'].forEach(k => delete ui.fields?.[k]); put('songs', s.id, s); ui.song = s.id; keep(); render(); say('Added to your songs.'); },
  'save-song'(fm) { const s = current(), v = n => fm.elements[n].value, lvl = s.level || 'standard'; const sections = s.sections.map((x, i) => { const c = clean(v('s' + i)); return c.length ? { ...x, [lvl]: c, ...(x.len && x.len.length !== c.length ? { len: c.map((_, i) => x.len[i] || s.beats) } : {}) } : x; }); ui.edit = false; patchSong({ title: v('title').trim() || s.title, artist: v('artist').trim(), bpm: num(v('bpm'), s.bpm, 40, 220), beats: num(v('beats'), s.beats, 1, 8), capo: num(v('capo'), 0, 0, 11), notes: v('notes').slice(0, 2000), sections }); say('Saved.'); render(); },
  async 'sync-in'(form) { const p = $('#syncline'), b = form.querySelector('button'); b.disabled = true; p.textContent = 'Signing in…'; const err = await AppSync.signIn($('#sy-mail').value.trim(), $('#sy-pw').value); b.disabled = false; if (err) return p.textContent = err; document.activeElement?.blur(); render(); say('Signed in. Syncing now.'); AppSync.now('rosette'); },
  'add-min'() { const n = num($('#add-min').value, 0, 1, 600); if (!n) return say('Enter the minutes as a number.'); addSession(n * 60, ''); $('#add-min').value = ''; document.activeElement.blur(); render(); }
};
document.addEventListener('submit', e => { e.preventDefault(); FORM[e.target.dataset.form]?.(e.target); });
let findT; document.addEventListener('input', e => { if (e.target.id !== 'q') return; ui.q = e.target.value; clearTimeout(findT); findT = setTimeout(() => { keep(); showFound(); }, 110); });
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
