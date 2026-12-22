/* The song library: Chord charts kept as plain files beside the app. No DOM in here. */
const Library = (() => {
  const SIZE = 250, norm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['\u2019]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // Both lists stay as one long text each: searching that is far quicker on a phone than 200,000 separate objects.
  let raw = '', key = '', rawAt = null, keyAt = null, loading = null, vocab = null; const parts = {};
  const get = async (u, kind) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r[kind](); };
  const starts = t => { let n = 1, p = -1; while ((p = t.indexOf('\n', p + 1)) >= 0) n++; const a = new Int32Array(n + 1); p = -1; for (let i = 1; i < n; i++) a[i] = p = t.indexOf('\n', p + 1), a[i]++; a[n] = t.length + 1; return a; };
  const load = () => loading ||= get('lib/songs.txt', 'text').then(t => {
    raw = t.trimEnd(); rawAt = starts(raw);
    key = ' ' + raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['\u2019]/g, '').replace(/[^\p{L}\p{N}\n\t]+/gu, ' ').replace(/ ?\n ?/g, '\n ').replace(/ ?\t ?/g, '\t '); keyAt = starts(key);
    if (keyAt.length !== rawAt.length) throw new Error('list');
  }).catch(e => { loading = null; rawAt = null; throw e; });
  const count = () => rawAt ? rawAt.length - 1 : 0;
  const at = i => { if (!rawAt || !(i < count())) return; const [title, artist, year] = raw.slice(rawAt[i], rawAt[i + 1] - 1).split('\t'), [nt, na] = key.slice(keyAt[i] + 1, keyAt[i + 1] - 1).split('\t '); return { i, title, artist, year, nt, na, all: ' ' + nt + ' ' + na }; };
  const lineOf = p => { let a = 0, b = count(); while (b - a > 1) { const m = (a + b) >> 1; keyAt[m] <= p ? a = m : b = m; } return a; };
  function scan(bit, max, ok) { const out = []; let p = 0; while ((p = key.indexOf(bit, p)) >= 0 && out.length < max) { const i = lineOf(p + (bit[0] === '\n')), s = at(i); if (!ok || ok(s)) out.push(s); p = keyAt[i + 1] - 1; } return out; }
  const near = (a, b, max) => {
    if (Math.abs(a.length - b.length) > max) return false;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i), pp = null;
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (pp && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1); } if (Math.min(...c) > max) return false; pp = p; p = c; }
    return p[b.length] <= max;
  };
  const NOISE = /\b(finger ?style|finger ?pick(ed|ing)?|strum(med|ming)?|chords?|tabs?|guitar|acoustic guitar|lesson|by|song)\b/g;
  const lead1 = s => norm(s.artist.split(',')[0]);
  const byArtist = (na, max) => scan('\t ' + na, max, s => lead1(s) === na);
  function rank(words, q) {
    const long = [...words].sort((a, b) => b.length - a.length)[0], seen = new Set(), out = [];
    // The list runs from best known to least, so the first few thousand are plenty. Exact names are added from anywhere.
    for (const s of [...scan(' ' + long, 3000, s => words.every(w => s.all.includes(' ' + w))), ...scan('\n ' + q + '\t', 200), ...byArtist(q, 200)]) {
      if (seen.has(s.i)) continue; seen.add(s.i);
      const m = s.nt === q || s.nt + ' ' + s.na === q || s.na + ' ' + s.nt === q ? .01 : s.na === q || lead1(s) === q ? .012 : s.nt.startsWith(q + ' ') ? .15 : words.every(w => (' ' + s.nt).includes(' ' + w)) ? .5 : 1;
      out.push([(s.i + 30) * m, s]);
    }
    return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  function search(text) {
    if (!rawAt) return null;
    let q = norm(text); const bare = q.replace(NOISE, ' ').replace(/ +/g, ' ').trim();
    const words = x => x.split(' ').filter(Boolean); if (!q) return { items: [], more: [], artist: '' };
    let hits = rank(words(q), q), guess = false; if (!hits.length && bare) hits = rank(words(q = bare), bare);
    if (!hits.length) {
      vocab ||= (() => { const m = new Map(), n = Math.min(count(), 90000); for (let i = 0; i < n; i++) for (const w of key.slice(keyAt[i], keyAt[i + 1]).split(/\s/)) if (w.length > 2) m.set(w, (m.get(w) || 0) + 1e5 / (i + 50)); return [...m].sort((a, b) => b[1] - a[1]); })();
      // A misspelt word becomes its closest well-known match.
      const w = words(q).map(x => x.length < 4 || key.includes(' ' + x) ? x : (vocab.find(([v]) => near(x, v, 1)) || (x.length > 6 && vocab.find(([v]) => near(x, v, 2))) || [x])[0]);
      q = w.join(' '); hits = rank(w, q); guess = true;
    }
    const items = hits.slice(0, 8), lead = items[0]?.artist.split(',')[0] || '', na = norm(lead);
    const solo = items.every(s => lead1(s) === na), more = solo || !na ? [] : byArtist(na, 14).filter(s => !items.some(x => x.i === s.i)).slice(0, 6);
    return { items: solo ? hits.slice(0, 14) : items, more, artist: lead, guess };
  }
  async function song(i) { const n = Math.floor(i / SIZE); parts[n] ||= get(`lib/${n}.json`, 'json').catch(e => { delete parts[n]; throw e; }); return (await parts[n])[i % SIZE]; }
  return { load, search, song, at, count, ready: () => !!rawAt };
})();
