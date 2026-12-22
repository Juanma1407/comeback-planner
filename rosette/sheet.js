/* Draws a song as printable pages and wraps them into a PDF. No libraries. */
const Sheet = (() => {
  const W = 1275, H = 1650, M = 85, CW = W - M * 2; // US Letter at 150 dots an inch
  const HEAD = 'Marcellus, Georgia, serif', BODY = 'Figtree, Helvetica, Arial, sans-serif';
  function pages(d) {
    const out = []; let c, x, y;
    const text = (t, tx, ty, size, o = {}) => { x.font = `${o.weight || 400} ${size}px ${o.head ? HEAD : BODY}`; x.fillStyle = o.color || '#111'; x.textAlign = o.align || 'left'; x.fillText(t, tx, ty, o.max); };
    const line = (a, b, e, f, w = 1.5, color = '#555') => { x.strokeStyle = color; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(e, f); x.stroke(); };
    const page = () => { c = document.createElement('canvas'); c.width = W; c.height = H; x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); out.push(c); y = M; };
    const need = h => { if (y + h > H - M - 40) page(); };
    const wrap = (t, size, color = '#333') => { x.font = `400 ${size}px ${BODY}`; let l = ''; for (const w of String(t).split(/\s+/)) { if (l && x.measureText(l + ' ' + w).width > CW) { need(size * 1.4); text(l, M, y += size * 1.4, size, { color }); l = w; } else l = l ? l + ' ' + w : w; } if (l) { need(size * 1.4); text(l, M, y += size * 1.4, size, { color }); } };
    page();
    text(d.title, M, y += 52, 56, { head: true, max: CW }); if (d.artist) text(d.artist, M, y += 40, 28, { color: '#555', max: CW });
    y += 18; wrap(d.facts.join('   ·   '), 26, '#111'); y += 10; line(M, y, W - M, y, 2, '#111'); y += 12;
    d.notes.forEach(n => wrap(n, 22));
    if (d.chords.length) {
      y += 22; need(250); text('Chords', M, y += 30, 32, { head: true }); y += 14;
      const per = 6, cell = CW / per;
      d.chords.forEach((ch, i) => {
        if (i % per === 0) { if (i) y += 232; need(232); }
        const fr = ch.fr, down = fr.filter(v => v > 0), hi = Math.max(0, ...down), base = hi <= 4 ? 1 : Math.min(...down), rows = Math.max(4, hi - base + 1), gx = M + (i % per) * cell + (cell - 125) / 2, top = y + 62, gh = 150, X = s => gx + s * 25, Y = r => top + r * gh / rows;
        text(ch.name, gx + 62, y + 30, 30, { head: true, align: 'center', max: cell - 8 });
        for (let s = 0; s < 6; s++) line(X(s), top, X(s), top + gh, 1.5);
        for (let r = 0; r <= rows; r++) line(X(0), Y(r), X(5), Y(r), !r && base === 1 ? 7 : 1.5, !r && base === 1 ? '#111' : '#555');
        if (base > 1) text(String(base), gx - 10, Y(.5) + 7, 21, { align: 'right' });
        fr.forEach((v, s) => { if (v < 0) text('×', X(s), top - 9, 26, { align: 'center' }); else if (!v) { x.strokeStyle = '#111'; x.lineWidth = 2; x.beginPath(); x.arc(X(s), top - 17, 7, 0, 7); x.stroke(); } else { x.fillStyle = '#111'; x.beginPath(); x.arc(X(s), Y(v - base + .5), 10, 0, 7); x.fill(); } });
      });
      y += 232;
    }
    if (d.pattern) { y += 10; need(90); text(d.pattern.label, M, y += 30, 32, { head: true }); y += 6; wrap(d.pattern.text, 30, '#111'); }
    const staff = (a, k, left, width) => {
      const b = a.bars[k], inside = t => t >= b.t - .001 && t < b.t + b.len - .001, X = t => left + 26 + (t - b.t) / b.len * (width - 40), Y = s => y + 34 + (5 - s) * 20;
      for (let s = 0; s < 6; s++) line(left, Y(s), left + width, Y(s), 1.2, '#999');
      line(left, Y(5), left, Y(0), 2, '#444'); line(left + width, Y(5), left + width, Y(0), 2, '#444');
      a.chords.filter(ch => inside(ch.t)).forEach(ch => text(ch.name, X(ch.t) - 8, y + 20, 26, { head: true }));
      a.notes.filter(n => inside(n.t)).forEach(n => { x.fillStyle = '#fff'; x.fillRect(X(n.t) - (n.f > 9 ? 13 : 8), Y(n.s) - 10, n.f > 9 ? 26 : 16, 20); text(String(n.f), X(n.t), Y(n.s) + 7, 21, { align: 'center', weight: 600 }); });
    };
    d.sections.forEach(sec => {
      if (sec.tab) {
        y += 18; need(215); text(sec.name, M, y += 32, 32, { head: true, max: CW }); y += 8;
        const per = 2, gap = 24, width = (CW - gap) / per; let col = 0, open = false;
        sec.tab.bars.forEach((b, k) => {
          // A label inside a section, such as the part with no tab, starts its own line.
          if (k && b.sec) { if (open) y += 165; col = 0; open = false; need(200); text(b.sec, M, y += 28, 24, { color: '#555' }); y += 4; }
          if (!col) need(165);
          staff(sec.tab, k, M + col * (width + gap), width); open = true; if (++col === per) { col = 0; y += 165; open = false; }
        });
        if (open) y += 165;
      } else {
        y += 18; need(130); text(sec.name, M, y += 32, 32, { head: true, max: CW }); y += 12;
        const per = 4, width = CW / per;
        sec.chords.forEach((ch, i) => {
          if (i % per === 0) { if (i) y += 74; need(74); }
          const left = M + (i % per) * width; x.strokeStyle = '#777'; x.lineWidth = 1.5; x.strokeRect(left, y, width, 74);
          text(ch.name, left + width / 2, y + (ch.beats ? 40 : 48), 32, { head: true, align: 'center', max: width - 12 });
          if (ch.beats) text(ch.beats, left + width / 2, y + 64, 18, { align: 'center', color: '#555' });
        });
        y += 74;
      }
    });
    y += 20; d.foot.forEach(n => wrap(n, 19, '#666'));
    out.forEach((p, i) => { x = p.getContext('2d'); text(`${d.title}   ·   page ${i + 1} of ${out.length}`, W / 2, H - 40, 18, { align: 'center', color: '#888', max: CW }); });
    return out;
  }
  // Each page goes in as one picture, so accents and symbols always come out right.
  function pdf(list) {
    const parts = [], at = [], enc = new TextEncoder(); let size = 0;
    const put = v => { const b = typeof v === 'string' ? enc.encode(v) : v; parts.push(b); size += b.length; };
    const obj = (n, body, stream) => { at[n] = size; put(`${n} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
    put('%PDF-1.4\n');
    obj(1, '<</Type/Catalog/Pages 2 0 R>>');
    obj(2, `<</Type/Pages/Count ${list.length}/Kids[${list.map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`);
    list.forEach((c, i) => {
      const n = 3 + i * 3, jpg = Uint8Array.from(atob(c.toDataURL('image/jpeg', .9).split(',')[1]), ch => ch.charCodeAt(0)), draw = 'q 612 0 0 792 0 0 cm /I Do Q';
      obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`);
      obj(n + 1, `<</Length ${draw.length}>>`, draw);
      obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>`, jpg);
    });
    const total = 3 + list.length * 3, start = size;
    put(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let n = 1; n < total; n++) put(String(at[n]).padStart(10, '0') + ' 00000 n \n');
    put(`trailer\n<</Size ${total}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
  return { pages, pdf };
})();
