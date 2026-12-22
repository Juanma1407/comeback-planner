/* Music engine: chord names, guitar shapes, pitch detection and take grading. No DOM in here. */
const Music = (() => {
  const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const LET = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
  const OPEN = [40,45,50,55,59,64];
  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const hz = (midi, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);

  // Interval sets. The first three listed after the root matter most when a shape must drop a note.
  const Q = {
    '':[0,4,7], m:[0,3,7], 5:[0,7], 6:[0,4,7,9], m6:[0,3,7,9], 7:[0,4,7,10], maj7:[0,4,7,11], m7:[0,3,7,10],
    mmaj7:[0,3,7,11], dim:[0,3,6], dim7:[0,3,6,9], m7b5:[0,3,6,10], aug:[0,4,8], sus2:[0,2,7], sus4:[0,5,7],
    '7sus4':[0,5,7,10], '9sus4':[0,5,7,10,2], add9:[0,4,7,2], madd9:[0,3,7,2], add11:[0,4,7,5], 9:[0,4,7,10,2], maj9:[0,4,7,11,2],
    m9:[0,3,7,10,2], 11:[0,7,10,2,5], m11:[0,3,7,10,5], 13:[0,4,7,10,9], maj13:[0,4,7,11,9], '69':[0,4,7,9,2],
    '7b9':[0,4,7,10,1], '7#9':[0,4,7,10,3], '7#5':[0,4,8,10], '7b5':[0,4,6,10], 'maj7#11':[0,4,7,11,6]
  };
  function quality(s) {
    s = s.replace(/[()\s,]/g, '').replace(/♯/g, '#').replace(/♭/g, 'b');
    s = s.replace(/^(Δ7?|M7|Maj7|major7|ma7)/, 'maj7').replace(/^M(9|13)/, 'maj$1').replace(/^(major|maj|M)$/, '')
      .replace(/^(minor|min|-)/, 'm').replace(/^m(M7|Maj7|maj7)$/, 'mmaj7')
      .replace(/^ø7?$/, 'm7b5').replace(/^(°7|o7)$/, 'dim7').replace(/^(°|o)$/, 'dim').replace(/^\+$/, 'aug').replace(/^(aug7|\+7)$/, '7#5')
      .replace(/^sus$/, 'sus4').replace(/^7sus$/, '7sus4').replace(/^2$/, 'sus2').replace(/^4$/, 'sus4').replace(/^m7-5$/, 'm7b5').replace(/^add2$/, 'add9').replace(/^add4$/, 'add11').replace(/^6add9$/, '69');
    return s in Q ? s : null;
  }
  function parse(name) {
    let t = String(name || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace('6/9', '69');
    const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(t);
    if (!m) return null;
    const q = quality(m[3]);
    if (q === null) return null;
    const pc = (l, a) => mod(LET[l] + (a === '#' ? 1 : a === 'b' ? -1 : 0), 12);
    const root = pc(m[1], m[2]), bass = m[4] ? pc(m[4], m[5]) : root;
    const pcs = Q[q].map(i => mod(root + i, 12));
    return { name: m[1] + m[2] + q + (m[4] ? '/' + m[4] + m[5] : ''), root, bass, q, pcs, flat: m[2] === 'b' };
  }
  function transpose(name, n) {
    const c = parse(name);
    if (!c || !n) return c ? c.name : name;
    const r = mod(c.root + n, 12), minor = /^(m|dim)/.test(c.q) && !/^maj/.test(c.q);
    // Everyday spellings: flats for Db Eb Ab Bb majors, sharps for C#m F#m G#m.
    const names = minor ? ['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'] : ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
    return names[r] + c.q + (c.bass !== c.root ? '/' + ([2,4,9,11,6,7].includes(r) ? SHARP : FLAT)[mod(c.bass + n, 12)] : '');
  }
  const noteNames = c => c.pcs.map(p => (c.flat || ['F','Bb'].includes(c.name) || (/^m/.test(c.q) && !/^maj/.test(c.q) && [0,2,5,7].includes(c.root)) ? FLAT : SHARP)[p]);

  const X = -1, KNOWN = {
    C:['x32010','x35553'], D:['xx0232','x57775'], Dm:['xx0231','x57765'], E:['022100'], Em:['022000'], F:['133211','xx3211'], G:['320003','320033','355433'],
    A:['x02220','577655'], Am:['x02210','577555'], B:['x24442'], Bm:['x24432'], A7:['x02020'], B7:['x21202'], C7:['x32310'], D7:['xx0212'], E7:['020100'], G7:['320001'],
    Am7:['x02010'], Em7:['022030','020000'], Dm7:['xx0211'], Bm7:['x20202','x24232'], Cmaj7:['x32000'], Gmaj7:['320002'], Dmaj7:['xx0222'], Amaj7:['x02120'], Fmaj7:['xx3210'], Emaj7:['021100'],
    Cadd9:['x32033'], Gadd9:['320203'], Dsus4:['xx0233'], Dsus2:['xx0230'], Asus2:['x02200'], Asus4:['x02230'], Esus4:['022200'], A7sus4:['x02030'],
    'D/F#':['200232'], 'G/B':['x20033','x20003'], 'C/G':['332010'], 'Am/G':['302210'], 'C/E':['032010'], 'A/C#':['x42220'], 'F#m':['244222'], 'C#m':['x46654'], 'G#m':['466444'],
    Cm:['x35543'], Gm:['355333'], Fm:['133111'], Bb:['x13331'], Eb:['x68886'], Ab:['466544'], 'F#':['244322'], Db:['x46664'], E5:['022xxx'], A5:['x022xx'], D5:['xx023x'], G5:['355xxx'], F5:['133xxx'], C5:['x355xx'], B5:['x244xx'], A9:['x02423'], B9:['x21222'], C9:['x32333'], D9:['x54555'], E9:['020102'], F9:['x87888'], Em9:['022032'],
    Cm7:['x35343'], Fm7:['131111'], Gm7:['353333'], 'F#m7':['242222'], 'C#m7':['x46454'], Bbmaj7:['x13231'], Bb7:['x13131'], F7:['131211'], 'G#m7':['464444']
  };
  const decode = s => [...s].map(ch => ch === 'x' ? X : +ch);

  function fingers(f) {
    const down = f.filter(x => x > 0);
    if (!down.length) return { n: 0, barre: 0 };
    const min = Math.min(...down), i = f.indexOf(min), after = f.slice(i);
    const canBarre = after.every(x => x === X || x >= min) && f.lastIndexOf(min) > i;
    if (canBarre && down.length > 3) return { n: 1 + down.filter(x => x > min).length, barre: min, from: i, to: f.lastIndexOf(min) };
    return { n: down.length, barre: 0 };
  }
  const cache = {};
  function shapes(name) {
    const c = parse(name);
    if (!c) return [];
    if (cache[c.name]) return cache[c.name];
    const out = [], seen = new Set();
    const add = f => { const k = f.join(); if (!seen.has(k)) { seen.add(k); out.push(f); } };
    const enh = SHARP[c.root] + c.name.replace(/^[A-G][#b]?/, ''), enf = FLAT[c.root] + c.name.replace(/^[A-G][#b]?/, '');
    (KNOWN[c.name] || KNOWN[enh] || KNOWN[enf] || []).forEach(s => add(decode(s)));
    if (c.q === '5') { const e = mod(c.root - 4, 12) || 12, a = mod(c.root - 9, 12) || 12; if (c.bass === c.root) { add([e, e + 2, e + 2, X, X, X]); add([X, a, a + 2, a + 2, X, X]); } return cache[c.name] = out.slice(0, 3); }
    const need = c.pcs.filter((p, i) => !(c.pcs.length > 3 && i === 2) && !(c.pcs.length > 4 && i === 0 && c.bass !== c.root));
    const set = new Set([...c.pcs, c.bass]), found = [];
    for (let base = 1; base <= 10; base++) {
      const opts = OPEN.map(o => {
        const r = [X];
        if (set.has(o % 12)) r.push(0);
        for (let f = base; f < base + 4; f++) if (set.has((o + f) % 12)) r.push(f);
        return r;
      });
      const go = (i, f) => {
        if (i < 6) { for (const x of opts[i]) go(i + 1, [...f, x]); return; }
        const lo = f.findIndex(x => x !== X), hi = 5 - [...f].reverse().findIndex(x => x !== X);
        if (lo < 0 || lo > 2 || hi < 4 || hi - lo < 3 || f.slice(lo, hi + 1).includes(X)) return;
        if ((OPEN[lo] + f[lo]) % 12 !== c.bass) return;
        const have = new Set(f.map((x, s) => x === X ? -1 : (OPEN[s] + x) % 12));
        if (need.some(p => !have.has(p))) return;
        const g = fingers(f);
        if (g.n > 4) return;
        const down = f.filter(x => x > 0), min = down.length ? Math.min(...down) : 0, span = down.length ? Math.max(...down) - min : 0;
        if (min > 4 && f.includes(0)) return;
        found.push([f, min * .9 + span * 1.1 + g.n * .7 + (g.barre ? 1.6 : 0) + (lo + 5 - hi) * .7 - f.filter(x => !x).length * .5 + c.pcs.filter(p => !have.has(p)).length]);
      };
      go(0, []);
    }
    found.sort((a, b) => a[1] - b[1]);
    const where = f => Math.min(...f.filter(x => x > 0), 99);
    for (const [f] of found) {
      if (out.length >= 4) break;
      if (out.length < 1 || out.every(o => Math.abs(where(o) - where(f)) >= 2)) add(f);
    }
    return cache[c.name] = out.slice(0, 4);
  }
  const midis = f => f.map((x, s) => x === X ? null : OPEN[s] + x);

  /* ---------- signal ---------- */
  // Normalised square difference (McLeod): steady on low E without octave slips.
  function pitch(buf, sr) {
    const W = buf.length >> 1, maxLag = Math.min(W, Math.floor(sr / 58)), minLag = Math.floor(sr / 480);
    let e = 0, mean = 0;
    for (const v of buf) mean += v;
    mean /= buf.length;
    for (const v of buf) e += (v - mean) ** 2;
    const rms = Math.sqrt(e / buf.length);
    if (rms < .0025) return { hz: 0, rms, clarity: 0 };
    const n = new Float32Array(maxLag + 2);
    for (let l = 0; l <= maxLag + 1; l++) {
      let ac = 0, m = 0;
      for (let i = 0; i < W; i++) { const a = buf[i] - mean, b = buf[i + l] - mean; ac += a * b; m += a * a + b * b; }
      n[l] = m ? 2 * ac / m : 0;
    }
    const peaks = [];
    let l = 1;
    while (l < maxLag && n[l] > 0) l++;
    while (l < maxLag) {
      while (l < maxLag && n[l] <= 0) l++;
      let best = -1;
      while (l < maxLag && n[l] > 0) { if (l >= minLag && n[l] >= n[l - 1] && n[l] >= n[l + 1] && (best < 0 || n[l] > n[best])) best = l; l++; }
      if (best > 0) peaks.push(best);
    }
    if (!peaks.length) return { hz: 0, rms, clarity: 0 };
    const top = Math.max(...peaks.map(p => n[p])), p = peaks.find(p => n[p] >= .9 * top);
    const a = n[p - 1], b = n[p], d = n[p + 1], den = a - 2 * b + d;
    return { hz: sr / (p + (den ? .5 * (a - d) / den : 0)), rms, clarity: b };
  }

  // Follows one plucked string: ignores the attack and the dying tail, and does not hop between strings on a stray reading.
  function tracker() {
    let hist = [], cur = -1, want = -1, wait = 0, peak = 0, prev = 0, skip = 0, quiet = 0, ema = null;
    const reset = () => { hist = []; ema = null; };
    return {
      reset() { reset(); cur = want = -1; peak = prev = wait = 0; },
      feed(p, open, a4 = 440, lock = -1) {
        if (!p.hz || p.clarity < .9) { prev = p.rms * .7 + prev * .3; if (++quiet === 25) { reset(); cur = -1; peak = 0; } return null; }
        quiet = 0;
        if (p.rms > prev * 1.7 && p.rms > .006) { peak = p.rms; reset(); skip = 2; } else peak = Math.max(peak * .995, p.rms);
        prev = p.rms;
        if (skip > 0) { skip--; return null; } if (p.rms < peak * .07) return null;
        // A string can speak an octave or a twelfth up; count that as the string itself.
        const off = open.map(m => { const c = 1200 * Math.log2(p.hz / hz(m, a4)); return [0, 1200, 1902].map(h => [c - h, Math.abs(c - h) + (h ? 60 + h / 20 : 0)]).filter((x, i) => !i || Math.abs(x[0]) < 70).sort((a, b) => a[1] - b[1])[0]; });
        let i = lock >= 0 ? lock : off.reduce((b, v, k) => v[1] < off[b][1] ? k : b, 0);
        if (i !== cur) { if (cur >= 0 && lock < 0 && (want !== i || ++wait < 3)) { if (want !== i) { want = i; wait = 1; } return null; } cur = i; want = -1; wait = 0; reset(); } else { want = -1; wait = 0; }
        const c = off[i][0]; if (hist.length && Math.abs(c - hist[hist.length - 1]) > 45) reset();
        hist.push(c); if (hist.length > 5) hist.shift(); if (hist.length < 2) return null;
        const m = [...hist].sort((a, b) => a - b)[hist.length >> 1]; ema = ema === null || Math.abs(m - ema) > 25 ? m : ema + (m - ema) * .45;
        return { i, cents: ema, hz: hz(open[i], a4) * 2 ** (ema / 1200) };
      }
    };
  }

  const TW = {};
  const twiddle = len => TW[len] ||= [Float64Array.from({ length: len / 2 }, (_, k) => Math.cos(2 * Math.PI * k / len)), Float64Array.from({ length: len / 2 }, (_, k) => -Math.sin(2 * Math.PI * k / len))];
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, [wr, wi] = twiddle(len);
      for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h, xr = re[b] * wr[k] - im[b] * wi[k], xi = re[b] * wi[k] + im[b] * wr[k];
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
  function mags(x, at, n, win) {
    const re = new Float64Array(n), im = new Float64Array(n), out = new Float64Array(n / 2);
    for (let i = 0; i < n; i++) re[i] = (x[at + i] || 0) * win[i];
    fft(re, im);
    for (let i = 0; i < n / 2; i++) out[i] = Math.hypot(re[i], im[i]);
    return out;
  }
  const hann = n => Float64Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n));
  const SR = 11025;
  function resample(x, sr) {
    if (sr === SR) return x;
    const r = sr / SR, half = Math.ceil(r * 8), out = new Float32Array(Math.floor(x.length / r));
    for (let i = 0; i < out.length; i++) {
      const c = i * r, i0 = Math.ceil(c - half);
      let s = 0, w = 0;
      for (let k = i0; k <= c + half; k++) {
        const t = (k - c) / r, g = (Math.abs(t) < 1e-6 ? 1 : Math.sin(Math.PI * t * .9) / (Math.PI * t * .9)) * (.5 + .5 * Math.cos(Math.PI * (k - c) / (half + 1)));
        w += g;
        if (k >= 0 && k < x.length) s += x[k] * g;
      }
      out[i] = s / w;
    }
    return out;
  }
  function onsets(x) {
    const N = 1024, H = 128, win = hann(N), flux = [], pad = N / 2;
    let prev = null, peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    if (peak < .004) return [];
    for (let at = -pad; at + pad < x.length; at += H) {
      const m = mags(x, at, N, win).map(v => Math.log1p(v * 6 / peak));
      let f = 0;
      if (prev) for (let k = 6; k < 420; k++) f += Math.max(0, m[k] - prev[k]);
      flux.push(f); prev = m;
    }
    const out = [], top = [...flux].sort((a, b) => b - a)[Math.floor(flux.length * .01)] || 0;
    for (let i = 3; i < flux.length - 3; i++) {
      if (flux[i] < Math.max(...flux.slice(i - 3, i + 4))) continue;
      const near = flux.slice(Math.max(0, i - 40), i + 40).sort((a, b) => a - b), med = near[near.length >> 1];
      const t = i * H / SR;
      if (flux[i] > med * 2 + top * .22 && (!out.length || t - out[out.length - 1] > .1)) out.push(t);
    }
    return out;
  }
  // Harmonic-aware template: each string also rings its fifth and major third overtones.
  function template(pcs) {
    const t = new Float64Array(12);
    pcs.forEach(p => { t[p] += 1; t[(p + 7) % 12] += .22; t[(p + 4) % 12] += .08; });
    return t;
  }
  const cos = (a, b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < 12; i++) { d += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2; } return x && y ? d / Math.sqrt(x * y) : 0; };
  function chroma(x, from, to, acc) {
    const N = 4096, win = hann(N), c = new Float64Array(12);
    let on = 0, off = 0, frames = 0;
    const last = Math.max(from, to - N * .6);
    for (let at = from; at <= last; at += 1024) {
      const m = mags(x, Math.floor(at), N, win);
      for (let k = 28; k < 480; k++) {
        if (m[k] < m[k - 1] || m[k] < m[k + 1]) continue;
        const a = m[k - 1], b = m[k], d = m[k + 1], den = a - 2 * b + d, f = (k + (den ? .5 * (a - d) / den : 0)) * SR / N;
        const midi = 69 + 12 * Math.log2(f / 440), r = Math.round(midi), cents = (midi - r) * 100;
        const w = b * (f > 500 ? 500 / f : 1);
        c[mod(r, 12)] += Math.sqrt(w) * Math.min(1, w);
        if (b > .5) { acc.sin += w * Math.sin(2 * Math.PI * cents / 100); acc.cos += w * Math.cos(2 * Math.PI * cents / 100); }
      }
      frames++;
    }
    return c;
  }
  const TRIADS = SHARP.flatMap(n => [n, n + 'm']).map(n => ({ n, pcs: parse(n).pcs }));

  /* plan: {chords:[names], beats, bpm, fixed}. fixed = the take began on the count-in; otherwise tempo is estimated. */
  function grade(pcm, sr, plan) {
    let x = resample(pcm, sr), peak = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v));
    if (peak < .006) return { error: 'quiet' };
    x = x.map(v => v / peak);
    const hits = onsets(x), dur = x.length / SR;
    if (hits.length < 3) return { error: 'few' };
    let bpm = plan.bpm, start = 0;
    const unit = b => 60 / b / (b <= 140 ? 2 : 1);
    const align = (ts, u) => { let s = 0, c = 0; ts.forEach(t => { s += Math.sin(2 * Math.PI * t / u); c += Math.cos(2 * Math.PI * t / u); }); return { r: Math.hypot(s, c) / ts.length, off: Math.atan2(s, c) / (2 * Math.PI) * u }; };
    if (!plan.fixed) {
      start = hits[0];
      let best = -1;
      for (let b = plan.bpm * .7; b <= plan.bpm * 1.35; b += .1) {
        const v = align(hits.map(t => t - start), unit(b)).r - Math.abs(Math.log2(b / plan.bpm)) * .15;
        if (v > best) { best = v; bpm = b; }
      }
    }
    const u = unit(bpm), beat = 60 / bpm, slot = beat * plan.beats;
    const rel = hits.map(t => t - start).filter(t => t > -.1);
    const off = plan.fixed ? clamp(align(rel, u).off, -.12, .28) : 0;
    const count = plan.fixed ? Math.min(plan.chords.length, Math.floor((dur + .15 * slot) / slot)) : Math.floor((hits[hits.length - 1] - start + u * .5) / slot) + 1;
    if (count < 2) return { error: 'short' };

    const dev = rel.map(t => { const d = t - off; return d - Math.round(d / u) * u; });
    const absd = dev.map(Math.abs).sort((a, b) => a - b), mean = absd.reduce((a, b) => a + b, 0) / absd.length;
    const timing = 100 * clamp((.85 - mean / (u / 4)) / .72);

    const acc = { sin: 0, cos: 0 }, slots = [], gaps = [], pure = [], weak = {};
    for (let i = 0; i < count; i++) {
      const name = plan.chords[i % plan.chords.length], c = parse(name), a = start + off + i * slot, b = Math.min(dur, a + slot);
      const mine = rel.map(t => t + start).filter(t => t >= a - u * .5 && t < b - u * .5);
      const s = { chord: name, ok: 0, heard: '', hits: mine.length };
      if (mine.length) {
        const from = Math.max(a, mine[0]) + Math.min(.06, slot * .05);
        const v = chroma(x, from * SR, b * SR, acc), sim = cos(v, template(c.pcs));
        let best = null;
        TRIADS.forEach(t => { const q = cos(v, template(t.pcs)); if (!best || q > best.q) best = { n: t.n, q, pcs: t.pcs }; });
        const same = c.pcs.length >= 3 && best.pcs.every(p => c.pcs.includes(p));
        s.ok = clamp(1 + (sim - (same ? Math.min(sim, best.q) : best.q) + .03) / .14) * clamp((sim - .55) / .2);
        if (s.ok < .6) s.heard = same ? '' : best.n;
        const ref = s.ok >= .6 ? c.pcs : best.pcs, tot = v.reduce((p, q) => p + q, 0), ring = new Set(ref.flatMap(p => [p, (p + 7) % 12]));
        let good = 0;
        v.forEach((q, p) => { if (ring.has(p)) good += q; });
        pure.push(tot ? good / tot : 0);
        if (s.ok >= .5) { const mx = Math.max(...v); c.pcs.forEach((p, k) => { const key = c.name + '|' + noteNames(c)[k]; (weak[key] ||= []).push(v[p] / mx); }); }
      }
      if (i && name !== plan.chords[(i - 1) % plan.chords.length]) gaps.push(mine.length ? clamp((mine[0] - a) / beat, 0, 2) : 2);
      slots.push(s);
    }
    const avg = a => a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0;
    const chords = 100 * avg(slots.map(s => s.ok));
    const clean = 100 * clamp((avg(pure) - .55) / .26) * (pure.length / slots.length);
    const changes = gaps.length ? 100 * clamp(1 - avg(gaps) / 1.1) : null;
    const parts = { chords, timing, clean, changes };
    let w = { chords: 45, timing: 25, clean: 15, changes: 15 }, sum = 0, tw = 0;
    for (const k in w) if (parts[k] !== null) { sum += parts[k] * w[k]; tw += w[k]; parts[k] = Math.round(parts[k]); }
    // Steady strumming of the wrong chords is not a good take: chords cap the total.
    const score = Math.round(Math.min(sum / tw, 25 + chords * .75));
    const cents = Math.round(Math.atan2(acc.sin, acc.cos) / (2 * Math.PI) * 100);
    const missing = Object.entries(weak).map(([k, a]) => [k, avg(a)]).filter(([, a]) => a < .35).map(([k]) => { const [chord, note] = k.split('|'); return { chord, note }; });
    
    const firstHalf = avg(dev.slice(0, dev.length >> 1)), secondHalf = avg(dev.slice(dev.length >> 1));
    return { score, parts, slots, bpm: Math.round(bpm), ms: Math.round(mean * 1000), cents, missing, drift: Math.round((secondHalf - firstHalf) * 1000), lateBeats: +avg(gaps).toFixed(2), strums: hits.length, seconds: Math.round(dur) };
  }

  // Plucked string (Karplus-Strong), used for sound in the app and for testing the grader.
  function pluck(f, sr, secs, vol = .5, seed = 0) {
    const n = Math.floor(sr * secs), out = new Float32Array(n), P = sr / f - 1.5, L = Math.floor(P), fr = P - L, d = new Float32Array(L + 2);
    let r = seed || 12345, lp = 0;
    for (let i = 0; i < d.length; i++) { r = (r * 16807) % 2147483647; lp = lp * .45 + (r / 1073741823 - 1) * .55; d[i] = lp; }
    let p = 0, prev = 0, last = 0;
    const len = L + 1, damp = .5 * .9965 ** (f / 200);
    for (let i = 0; i < n; i++) {
      const a = d[p], b = d[(p + 1) % len], v = a * (1 - fr) + fr * prev;
      prev = a; out[i] = v * vol * Math.min(1, (n - i) / 400);
      d[p] = damp * (v + last); last = v;
      p = (p + 1) % len;
    }
    return out;
  }
  return { SHARP, FLAT, OPEN, Q, KNOWN, decode, parse, transpose, noteNames, shapes, fingers, midis, hz, mod, clamp, pitch, tracker, onsets, resample, grade, pluck };
})();
if (typeof module !== 'undefined') module.exports = Music;
