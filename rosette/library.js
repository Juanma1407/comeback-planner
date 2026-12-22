/* The song library: 106,000 chord charts kept as plain files beside the app. No DOM in here. */
const Library = (() => {
  const SIZE = 250, norm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['\u2019]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  let list = null, loading = null, vocab = null; const parts = {};
  const get = async (u, kind) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r[kind](); };
  const load = () => loading ||= get('lib/songs.txt', 'text').then(t => {
    list = t.trimEnd().split('\n').map((l, i) => { const [title, artist, year] = l.split('\t'), nt = norm(title), na = norm(artist); return { i, title, artist, year, nt, na, all: ' ' + nt + ' ' + na }; });
    return list;
  }).catch(e => { loading = null; throw e; });
  const near = (a, b, max) => {
    if (Math.abs(a.length - b.length) > max) return false;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i), pp = null;
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (pp && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1); } if (Math.min(...c) > max) return false; pp = p; p = c; }
    return p[b.length] <= max;
  };
  const NOISE = /\b(finger ?style|finger ?pick(ed|ing)?|strum(med|ming)?|chords?|tabs?|guitar|acoustic guitar|lesson|by|song)\b/g;
  function rank(words, q) {
    const out = [];
    for (const s of list) {
      if (!words.every(w => s.all.includes(' ' + w))) continue;
      const first = s.na.split(' and ')[0];
      const m = s.nt === q || s.nt + ' ' + s.na === q || s.na + ' ' + s.nt === q ? .01 : s.na === q || norm(s.artist.split(',')[0]) === q ? .012 : s.nt.startsWith(q + ' ') ? .15 : words.every(w => (' ' + s.nt).includes(' ' + w)) ? .5 : 1;
      out.push([(s.i + 30) * m, s]);
    }
    return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  function search(text) {
    if (!list) return null;
    let q = norm(text); const bare = q.replace(NOISE, ' ').replace(/ +/g, ' ').trim();
    const words = x => x.split(' ').filter(Boolean); if (!q) return { items: [], more: [], artist: '' };
    let hits = rank(words(q), q); if (!hits.length && bare) hits = rank(words(q = bare), bare);
    if (!hits.length) {
      vocab ||= (() => { const m = new Map(); for (const s of list) for (const w of s.all.split(' ')) if (w.length > 2) m.set(w, (m.get(w) || 0) + 1e5 / (s.i + 50)); return [...m].sort((a, b) => b[1] - a[1]); })();
      // A misspelt word becomes its closest well-known match.
      const w = words(q).map(x => x.length < 4 || list.some(s => s.all.includes(' ' + x)) ? x : (vocab.find(([v]) => near(x, v, 1)) || (x.length > 6 && vocab.find(([v]) => near(x, v, 2))) || [x])[0]);
      q = w.join(' '); hits = rank(w, q);
    }
    const items = hits.slice(0, 8), lead = items[0]?.artist.split(',')[0] || '', na = norm(lead);
    const solo = items.every(s => norm(s.artist.split(',')[0]) === na), more = solo ? [] : list.filter(s => norm(s.artist.split(',')[0]) === na && !items.includes(s)).slice(0, 6);
    return { items: solo ? hits.slice(0, 14) : items, more, artist: lead };
  }
  async function song(i) { const n = Math.floor(i / SIZE); parts[n] ||= get(`lib/${n}.json`, 'json').catch(e => { delete parts[n]; throw e; }); return (await parts[n])[i % SIZE]; }
  return { load, search, song, at: i => list?.[i], ready: () => !!list };
})();
