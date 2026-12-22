/* Turns chords into picking patterns, and melodies into playable fingerstyle tab. Needs music.js. No DOM in here. */
const Finger = (() => {
  const M = typeof Music !== 'undefined' ? Music : require('./music.js');
  const OPEN = M.OPEN, LET = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  /* ---------- traditional tunes, all long out of copyright ----------
     {Chord} NOTE:beats | next bar. One beat when no length is given. A short first bar is a pick-up. */
  const TUNES = [
    { id: 'silent-night', home: -2, title: 'Silent Night', by: 'Gruber, 1818', xmas: 1, key: 'C', meter: 3, bpm: 84, level: 'Gentle', m: `{C} G4:1.5 A4:.5 G4 | E4:3 | G4:1.5 A4:.5 G4 | E4:3 | {G} D5:2 D5 | B4:3 | {C} C5:2 C5 | G4:3 | {F} A4:2 A4 | C5:1.5 B4:.5 A4 | {C} G4:1.5 A4:.5 G4 | E4:3 | {F} A4:2 A4 | C5:1.5 B4:.5 A4 | {C} G4:1.5 A4:.5 G4 | E4:3 | {G} D5:2 D5 | {G7} F5:1.5 D5:.5 B4 | {C} C5:3 | E5:3 | {C} C5 G4 E4 | {G7} G4:1.5 F4:.5 D4 | {C} C4:3` },
    { id: 'jingle-bells', title: 'Jingle Bells', by: 'Pierpont, 1857', xmas: 1, key: 'G', meter: 4, bpm: 112, level: 'Gentle', m: `{G} B4 B4 B4:2 | B4 B4 B4:2 | B4 D5 G4:1.5 A4:.5 | B4:4 | {C} C5 C5 C5:1.5 C5:.5 | {G} C5 B4 B4 B4:.5 B4:.5 | {A7} B4 A4 A4 B4 | {D7} A4:2 D5:2 | {G} B4 B4 B4:2 | B4 B4 B4:2 | B4 D5 G4:1.5 A4:.5 | B4:4 | {C} C5 C5 C5:1.5 C5:.5 | {G} C5 B4 B4 B4:.5 B4:.5 | {D7} D5 D5 C5 A4 | {G} G4:4` },
    { id: 'joy-to-the-world', title: 'Joy to the World', by: 'Watts and Mason, 1848', xmas: 1, key: 'D', meter: 2, bpm: 76, level: 'Challenging', m: `{D} D5 C#5:.75 B4:.25 | A4:1.5 G4:.5 | F#4 {A} E4 | {D} D4:1.5 A4:.5 | {G} B4:1.5 B4:.5 | {A} C#5:1.5 C#5:.5 | {D} D5:1.5 D5:.5 | D5:.5 C#5:.5 B4:.5 A4:.5 | A4:.75 G4:.25 F#4:.5 D5:.5 | D5:.5 C#5:.5 B4:.5 A4:.5 | A4:.75 G4:.25 F#4:.5 F#4:.5 | F#4:.5 F#4:.5 F#4:.5 F#4:.25 G4:.25 | A4:1.5 G4:.25 F#4:.25 | {A7} E4:.5 E4:.5 E4:.5 E4:.25 F#4:.25 | G4:1.5 F#4:.25 E4:.25 | {D} D4:.5 D5 B4:.5 | A4:.75 G4:.25 F#4:.5 G4:.5 | F#4 {A7} E4 | {D} D4:2` },
    { id: 'deck-the-halls', home: 5, title: 'Deck the Halls', by: 'Welsh traditional', xmas: 1, key: 'C', meter: 4, bpm: 104, level: 'Moderate', m: `{C} G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | {G7} D4:.5 E4:.5 F4:.5 D4:.5 {C} E4:1.5 D4:.5 | C4 {G} B3 {C} C4:2 | {C} G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | {G7} D4:.5 E4:.5 F4:.5 D4:.5 {C} E4:1.5 D4:.5 | C4 {G} B3 {C} C4:2 | {G} D4:1.5 E4:.5 F4 D4 | {C} E4:1.5 F4:.5 G4 D4 | {C} E4:.5 F#4:.5 G4 {D7} A4:.5 B4:.5 C5 | {G} B4 {D7} A4 {G} G4:2 | {C} G4:1.5 F4:.5 E4 D4 | C4 D4 E4 C4 | {F} A4:.5 A4:.5 A4:.5 A4:.5 {C} G4:1.5 F4:.5 | E4 {G} D4 {C} C4:2` },
    { id: 'we-wish-you', title: 'We Wish You a Merry Christmas', by: 'English traditional', xmas: 1, key: 'G', meter: 3, bpm: 132, level: 'Moderate', m: `D4 | {G} G4 G4:.5 A4:.5 G4:.5 F#4:.5 | {C} E4 E4 E4 | {A7} A4 A4:.5 B4:.5 A4:.5 G4:.5 | {D} F#4 D4 D4 | {B7} B4 B4:.5 C5:.5 B4:.5 A4:.5 | {Em} G4 E4 D4:.5 D4:.5 | {C} E4 {D7} A4 F#4 | {G} G4:2 D4 | {G} G4 G4 G4 | {D} F#4:2 F#4 | {A7} G4 F#4 E4 | {D} D4:2 A4 | {G} B4 A4 G4 | D5 D4 D4:.5 D4:.5 | {C} E4 {D7} A4 F#4 | {G} G4:3` },
    { id: 'o-come-all-ye-faithful', title: 'O Come, All Ye Faithful', by: 'Wade, 1743', xmas: 1, key: 'G', meter: 4, bpm: 96, level: 'Moderate', m: `G4 | {G} G4:2 D4 G4 | {D} A4:2 D4:2 | {G} B4 A4 B4 C5 | B4:2 {D} A4 {G} G4 | {Em} G4:2 {D} F#4 {A} E4 | {D} F#4 G4 A4 B4 | F#4:2 {A7} E4:1.5 D4:.5 | {D} D4:4 | {G} D5:2 C5 B4 | {Am} C5:2 {G} B4:2 | {D} A4 B4 {G} G4 {D} A4 | F#4:1.5 E4:.5 D4 G4 | {G} G4 F#4 G4 A4 | G4:2 D4 B4 | B4 A4 B4 C5 | B4:2 {D} A4 {G} B4 | {C} C5 {G} B4 {D} A4 {Em} G4 | {D} F#4:2 {G} G4 {C} C5 | {G} B4:2 {D7} A4:1.5 G4:.5 | {G} G4:4` },
    { id: 'the-first-noel', title: 'The First Noel', by: 'Cornish traditional', xmas: 1, key: 'D', meter: 3, bpm: 96, level: 'Moderate', m: `F#4:.5 E4:.5 | {D} D4:1.5 E4:.5 F#4:.5 G4:.5 | A4:2 B4:.5 C#5:.5 | D5 {A} C#5 {G} B4 | {D} A4:2 B4:.5 C#5:.5 | {G} D5 C#5 B4 | {D} A4 {G} B4 {A} C#5 | {D} D5 {A} A4 G4 | {D} F#4:2 F#4:.5 E4:.5 | {D} D4:1.5 E4:.5 F#4:.5 G4:.5 | A4:2 D5:.5 C#5:.5 | {G} B4:2 B4 | {D} A4:3 | {G} D5 C#5 B4 | {D} A4 {G} B4 {A} C#5 | {D} D5 {A} A4 G4 | {D} F#4:3` },
    { id: 'god-rest-ye', title: 'God Rest Ye Merry, Gentlemen', by: 'English traditional', xmas: 1, key: 'Em', meter: 4, bpm: 120, level: 'Moderate', m: `E4 | {Em} E4 B4 B4 A4 | G4 F#4 E4 D4 | {C} E4 F#4 G4 A4 | {B7} B4:3 E4 | {Em} E4 B4 B4 A4 | G4 F#4 E4 D4 | {C} E4 F#4 G4 A4 | {B7} B4:3 B4 | {Am} C5 A4 B4 C5 | {G} D5 E5 B4 A4 | {Em} G4 E4 F#4 G4 | {D} A4:2 G4 A4 | {G} B4:2 C5 B4 | {B7} B4 A4 G4 F#4 | {Em} E4:2 G4:.5 F#4:.5 E4 | {D} A4:2 G4 A4 | {G} B4 C5 D5 E5 | {B7} B4 A4 G4 F#4 | {Em} E4:4` },
    { id: 'greensleeves', title: 'Greensleeves', by: 'English traditional', also: 'What Child Is This', xmas: 1, key: 'Am', meter: 3, bpm: 108, level: 'Moderate', m: `A4 | {Am} C5:2 D5 | E5:1.5 F5:.5 E5 | {G} D5:2 B4 | G4:1.5 A4:.5 B4 | {Am} C5:2 A4 | A4:1.5 G#4:.5 A4 | {E} B4:2 G#4 | E4:2 A4 | {Am} C5:2 D5 | E5:1.5 F5:.5 E5 | {G} D5:2 B4 | G4:1.5 A4:.5 B4 | {Am} C5:1.5 B4:.5 A4 | {E} G#4:1.5 F#4:.5 G#4 | {Am} A4:3 | A4:3 | {C} G5:3 | G5:1.5 F#5:.5 E5 | {G} D5:2 B4 | G4:1.5 A4:.5 B4 | {Am} C5:2 A4 | A4:1.5 G#4:.5 A4 | {E} B4:2 G#4 | E4:3 | {C} G5:3 | G5:1.5 F#5:.5 E5 | {G} D5:2 B4 | G4:1.5 A4:.5 B4 | {Am} C5:1.5 B4:.5 A4 | {E} G#4:1.5 F#4:.5 G#4 | {Am} A4:3` },
    { id: 'auld-lang-syne', home: -2, title: 'Auld Lang Syne', by: 'Scottish traditional', key: 'G', meter: 4, bpm: 92, level: 'Moderate', m: `D4 | {G} G4:1.5 G4:.5 G4 B4 | {D} A4:1.5 G4:.5 A4 B4 | {G} G4:1.5 G4:.5 B4 D5 | {C} E5:3 E5 | {G} D5:1.5 B4:.5 B4 G4 | {D} A4:1.5 G4:.5 A4 B4 | {C} G4:1.5 E4:.5 {D} E4 D4 | {G} G4:3 E5 | {G} D5:1.5 B4:.5 B4 G4 | {D} A4:1.5 G4:.5 A4 E5 | {G} D5:1.5 B4:.5 B4 D5 | {C} E5:3 E5 | {G} D5:1.5 B4:.5 B4 G4 | {D} A4:1.5 G4:.5 A4 B4 | {C} G4:1.5 E4:.5 {D} E4 D4 | {G} G4:4` },
    { id: 'amazing-grace', title: 'Amazing Grace', by: 'Newton, 1779', key: 'G', meter: 3, bpm: 80, level: 'Gentle', m: `D4 | {G} G4:2 B4:.5 G4:.5 | B4:2 A4 | {C} G4:2 E4 | {G} D4:2 D4 | {G} G4:2 B4:.5 G4:.5 | B4:2 A4 | {D} D5:3 | D5:2 B4 | {G} D5:2 B4:.5 G4:.5 | B4:2 A4 | {C} G4:2 E4 | {G} D4:2 D4 | {G} G4:2 B4:.5 G4:.5 | {D} B4:2 A4 | {G} G4:3` },
    { id: 'ode-to-joy', home: -5, title: 'Ode to Joy', by: 'Beethoven, 1824', key: 'G', meter: 4, bpm: 104, level: 'Gentle', m: `{G} B4 B4 C5 D5 | {D} D5 C5 B4 A4 | {G} G4 G4 A4 B4 | B4:1.5 {D} A4:.5 A4:2 | {G} B4 B4 C5 D5 | {D} D5 C5 B4 A4 | {G} G4 G4 A4 B4 | {D} A4:1.5 {G} G4:.5 G4:2 | {D} A4 A4 {G} B4 G4 | {D} A4 B4:.5 C5:.5 {G} B4 G4 | {D} A4 B4:.5 C5:.5 {G} B4 A4 | {Em} G4 {A7} A4 {D} D4:2 | {G} B4 B4 C5 D5 | {D} D5 C5 B4 A4 | {G} G4 G4 A4 B4 | {D} A4:1.5 {G} G4:.5 G4:2` }
  ];

  // Text to timed notes and chords. fallback = chord names laid end to end, used when the text names none.
  function read(text, meter, fallback = [], each = meter) {
    const notes = [], chords = [], bars = [], bad = [];
    let t = 0;
    const parts = String(text).split('|').map(b => b.trim()).filter(Boolean), marked = parts.length > 1;
    for (const b of parts) {
      const from = t;
      for (const k of b.replace(/\{\s*([^}]+?)\s*\}/g, ' {$1} ').split(/\s+/).filter(Boolean)) {
        const c = /^\{(.+)\}$/.exec(k), n = /^([A-Ga-g])([#b♯♭]?)(\d)(?::(\d*\.?\d+))?$/.exec(k), r = /^(?:r|R|-)(?::(\d*\.?\d+))?$/.exec(k), x = /^([1-6])-(\d{1,2})(?::(\d*\.?\d+))?$/.exec(k);
        if (c) { const p = M.parse(c[1]); if (p) chords.push({ t, name: p.name }); else bad.push(k); }
        else if (x) { // string-fret, such as 6-3:1
          const d = Math.max(.25, Math.round((x[3] ?? 1) * 4) / 4), pos = { s: 6 - x[1], f: +x[2] };
          if (pos.f <= 17) notes.push({ t, d, m: OPEN[pos.s] + pos.f, pos }); else bad.push(k);
          t += d;
        } else if (n || r) {
          const d = Math.max(.25, Math.round((n ? n[4] ?? 1 : r[1] ?? 1) * 4) / 4);
          if (n) { const m = 12 * (+n[3] + 1) + LET[n[1].toUpperCase()] + (/[#♯]/.test(n[2]) ? 1 : n[2] ? -1 : 0); if (m >= 40 && m <= 84) notes.push({ t, d, m }); else bad.push(k); }
          t += d;
        } else bad.push(k);
      }
      if (t > from) bars.push({ t: from, len: t - from });
    }
    const pick = bars.length > 1 && bars[0].len < meter ? bars[0].len : 0;
    const odd = bars.filter((b, i) => i && i < bars.length - 1 && Math.abs(b.len - meter) > .01).length;
    let B = bars;
    if (!marked || odd) { B = []; if (pick && marked) B.push({ t: 0, len: pick }); for (let x = marked ? pick : 0; x < t - .01; x += meter) B.push({ t: x, len: meter }); }
    if (!chords.length && fallback.length) for (let i = 0, x = pick; x < t; i++, x += each) chords.push({ t: x, name: fallback[i % fallback.length] });
    return { notes, chords, bars: B, len: t, meter, bad, odd };
  }

  const ok = (...f) => { const d = f.filter(x => x > 0); if (!d.length) return true; const a = Math.min(...d), b = Math.max(...d); return b - a <= (a >= 5 ? 4 : 3); };
  const places = (m, lo, hi, top = 12) => OPEN.map((o, s) => ({ s, f: m - o })).filter(p => p.s >= lo && p.s <= hi && p.f >= 0 && p.f <= top);

  /* mode: 'tune' = melody alone, 'bass' = melody and bass, 'full' = plus the chord filled in between. */
  function arrange(src, mode = 'full') {
    const out = [], { notes, chords, len } = src;
    const segs = mode === 'tune' ? [] : chords.map((c, i) => ({ ...c, end: chords[i + 1]?.t ?? len, p: M.parse(c.name) })).filter(c => c.end > c.t)
      // a chord held over several bars gets fresh bass in each
      .flatMap(c => { const cuts = [c.t, ...src.bars.map(b => b.t).filter(t => t > c.t + .01 && t < c.end - .01), c.end]; return cuts.slice(0, -1).map((t, i) => ({ ...c, t, end: cuts[i + 1] })); });
    const first = segs[0]?.t ?? Infinity;
    const groups = [{ t: -1, end: first, p: null }, ...segs];
    let last = null;
    for (const g of groups) {
      const mine = notes.filter(n => n.t >= g.t && n.t < g.end);
      const sounding = g.p && !mine.some(n => n.t === g.t) ? out.filter(n => n.v === 'm' && n.t < g.t && n.t + n.d > g.t).pop() : null;
      const basses = !g.p ? [null] : OPEN.slice(0, 4).flatMap((o, s) => { const f = M.mod(g.p.bass - o, 12); return (s < 3 || f === 0) && f <= 8 ? [{ s, f }] : []; });
      let best = null;
      for (const b of basses) {
        if (sounding && b && (sounding.s <= b.s || !ok(b.f, sounding.f))) continue;
        let paths = [{ cost: b ? b.f * .5 + (b.s === 3 ? 3 : 0) : 0, seq: [], at: last }];
        for (const n of mine) {
          const next = [];
          for (const p of n.pos ? (b && n.pos.s <= b.s ? [] : [n.pos]) : places(n.m, b ? b.s + 1 : mode === 'tune' ? 0 : 2, 5)) for (const q of paths) {
            let c = q.cost + p.f * .22 + (p.f > 5 ? 1 : 0);
            if (q.at) c += p.f && q.at.f ? Math.abs(p.f - q.at.f) * .55 : 0;
            if (b && !ok(b.f, p.f)) c += n.t === g.t ? 60 : 5;
            next.push({ cost: c, seq: [...q.seq, p], at: p });
          }
          const top = {}; for (const x of next) { const k = x.at.s; if (!top[k] || x.cost < top[k].cost) top[k] = x; }
          paths = Object.values(top);
          if (!paths.length) break;
        }
        const w = paths.sort((x, y) => x.cost - y.cost)[0];
        if (w && (!best || w.cost < best.cost)) best = { ...w, b };
      }
      if (!best) { // no bass fits under this melody: play the tune alone here
        const seq = mine.map(n => n.pos || places(n.m, 0, 5, 17).sort((x, y) => x.f - y.f)[0]);
        best = { seq, b: null, at: seq[seq.length - 1] || last };
      }
      last = best.at || last;
      const mel = mine.map((n, i) => ({ t: n.t, d: n.d, ...best.seq[i], v: 'm' })).filter(n => n.f !== undefined);
      out.push(...mel);
      if (!best.b) continue;
      const active = t => [...mel].reverse().find(n => n.t <= t + .001 && n.t + n.d > t + .001) || (sounding && sounding.t + sounding.d > t ? sounding : null);
      const span = g.end - g.t; let held = best.b;
      const low = [{ t: g.t, d: span, ...held, v: 'b' }];
      if (span >= 4) { // alternate to the fifth half-way through
        const h = g.t + 2, a = active(h), five = g.p.pcs[2] ?? g.p.pcs[1];
        const alt = OPEN.slice(0, 3).map((o, s) => ({ s, f: M.mod(five - o, 12) })).filter(x => x.f <= 5 && (!a || (x.s < a.s && ok(x.f, a.f)))).sort((x, y) => x.f - y.f)[0];
        low[0].d = 2; low.push({ t: h, d: span - 2, ...(alt || held), v: 'b' });
      }
      out.push(...low);
      if (mode !== 'full') continue;
      let prevS = -1, prevF = -1;
      for (let t = g.t + .5; t < g.end - .001; t += .5) {
        if (Math.abs(t % 1) < .01 && !(span >= 1)) continue;
        if (mel.some(n => Math.abs(n.t - t) < .26) || low.some(n => n.t === t)) continue;
        const a = active(t), b = [...low].reverse().find(n => n.t <= t), top = a ? a.s : 6;
        const c = [];
        for (let s = b.s + 1; s < Math.min(top, 5); s++) for (let f = 0; f <= 7; f++) {
          const pc = (OPEN[s] + f) % 12;
          if (s < 1 || !g.p.pcs.includes(pc) || !ok(b.f, f, a ? a.f : 0)) continue;
          c.push({ s, f, cost: f * .6 + (s === prevS ? 3 : 0) + (s === 1 ? 2.5 : 0) + (pc === g.p.pcs[1] ? -.5 : 0) + (s === 2 ? .3 : 0) });
        }
        const w = c.sort((x, y) => x.cost - y.cost)[0];
        // never drone on one note: repeat it only on the beat
        if (w && !(w.s === prevS && w.f === prevF && t % 1)) { out.push({ t, d: .5, s: w.s, f: w.f, v: 'i' }); prevS = w.s; prevF = w.f; }
      }
    }
    out.sort((a, b) => a.t - b.t || a.s - b.s);
    return { notes: out, bars: src.bars, chords, len };
  }

  const shiftBy = (src, k) => k ? { ...src, notes: src.notes.map(({ pos, ...n }) => ({ ...n, m: n.m + k })), chords: src.chords.map(c => ({ ...c, name: M.transpose(c.name, k) })) } : src;
  const EASY = new Set(['C','G','D','A','E','Am','Em','Dm','A7','D7','E7','G7','B7','C7','Fmaj7','Cadd9','Am7','Em7','Dm7','Cmaj7','Gmaj7']);
  // The key that keeps the tune low on the neck, with open basses and friendly chords.
  // home: stay in this key (a semitone offset) and only choose the octave.
  function fit(src, home = null) {
    let best = { k: 0, cost: Infinity };
    if (src.notes.some(n => n.pos)) return 0;
    for (let k = -17; k <= 14; k++) {
      if (home !== null && M.mod(k - home, 12)) continue;
      const s = shiftBy(src, k);
      if (s.notes.some(n => n.m < (home === null ? 52 : 47) || n.m > 79)) continue;
      const a = arrange(s, 'bass'), n = a.notes.length || 1;
      const bare = s.chords.filter(c => !a.notes.some(x => x.v === 'b' && x.t === c.t)).length;
      const cost = a.notes.reduce((t, x) => t + x.f + (x.f > 4 ? 2 : 0) + (x.f > 7 ? 3 : 0), 0) / n + bare * 1.5 + s.chords.filter(c => !EASY.has(c.name)).length / (s.chords.length || 1) * 2.5;
      if (cost < best.cost) best = { k, cost };
    }
    return best.k;
  }

  /* ---------- picking patterns: eight half-beats, R root, A next bass string, 4-1 string numbers ---------- */
  const PATTERNS = [
    { id: 'walk', name: 'Up and down', tip: 'Play the strings one at a time from the lowest to the thinnest, then come back. The even, flowing sound of House of the Rising Sun.', p: ['0', '1', '2', '3', '4', '3', '2', '1'] },
    { id: 'roll', name: 'Arpeggio', tip: 'Thumb plays the bass, then index, middle and ring take one string each. The all-round pattern for ballads.', p: ['R', '3s', '2s', '1s', 'A', '3s', '2s', '1s'], w: ['R', '3s', '2s', '1s', '2s', '3s'] },
    { id: 'pinch', name: 'Pinch and roll', tip: 'Thumb and ring finger pluck the bass and thinnest string together, then the middle strings follow. Fuller, good for choruses.', p: ['R 1s', '3s', '2s', '3s', 'A 1s', '3s', '2s', '3s'], w: ['R 1s', '3s', '2s', '3s', '2s', '3s'] },
    { id: 'travis', name: 'Travis picking', tip: 'The thumb swaps between two bass strings on every beat while the fingers play in between. The bouncy sound of country and folk.', p: ['R 1s', '', 'A', '2s', 'R', '3s', 'A', '2s'], w: ['R 1s', '', 'A', '2s', 'A', '3s'] },
    { id: 'slow', name: 'Slow arpeggio', tip: 'One note on each beat, left to ring. Sparse, good for quiet verses.', p: ['R', '', '3s', '', '2s', '', '1s', ''], w: ['R', '', '3s', '', '2s', ''] }
  ];
  // id is a pattern's id, or the song's own pattern: half-beats of R, A or string numbers, such as ['R 1','3','2','3'].
  function pick(names, beats, id, lens, shapeOf = n => M.shapes(n)[0]) {
    const own = Array.isArray(id) ? id.map(x => x.replace(/\b([1-6])\b/g, '$1s')) : null, P = own ? { p: own } : PATTERNS.find(p => p.id === id) || PATTERNS[1], out = [], chords = [], per = beats < 3 ? beats * 2 : beats, bar = beats * 2, row = bar % 8 && bar >= 6 && bar % 6 === 0 && P.w ? P.w : P.p; let at = 0;
    names.forEach((name, i) => {
      const f = shapeOf(name), t0 = at, L = lens?.[i] || beats, slots = Math.round(L * 2); at += L; if (!f) return;
      chords.push({ t: t0, name });
      const on = f.map((x, s) => x < 0 ? -1 : s).filter(s => s >= 0), root = on[0], alt = on.find(s => s > root && s <= 3) ?? root;
      for (let k = 0; k < slots; k++) {
        const used = new Set();
        for (const tok of row[(own ? Math.round(t0 * 2) + k : k) % row.length].split(' ').filter(Boolean)) {
          let s = tok === 'R' ? root : tok === 'A' ? alt : tok.endsWith('s') ? 6 - parseInt(tok) : on[Math.min(+tok, on.length - 1)];
          while (f[s] < 0 && s > root) s--;
          if (used.has(s)) continue; used.add(s);
          out.push({ t: t0 + k / 2, d: .5, s, f: f[s], v: tok === 'R' || tok === 'A' || tok === '0' || (own && s < 3) ? 'b' : 'i' });
        }
      }
    });
    const len = at, bars = []; for (let t = 0; t < len; t += per) bars.push({ t, len: Math.min(per, len - t) });
    return { notes: out.sort((a, b) => a.t - b.t || a.s - b.s), chords, bars, len };
  }
  const hand = n => n.v === 'b' || n.s < 2 ? 'p' : n.s === 2 ? (n.v === 'm' ? 'i' : 'p') : 'ima'[n.s - 3];
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').replace(/\b(finger ?style|finger ?picking|finger ?picked|christmas (song|carol)|guitar|chords?|tabs?|song|solo|version|on|for|by|the|o|oh|a)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const lookup = q => { const k = norm(q); return k ? TUNES.find(t => norm(t.title) === k || (t.also && norm(t.also) === k) || norm(t.title).startsWith(k) && k.split(' ').length > 1) : null; };
  return { TUNES, PATTERNS, read, arrange, shiftBy, fit, pick, hand, lookup, ok };
})();
if (typeof module !== 'undefined') module.exports = Finger;
