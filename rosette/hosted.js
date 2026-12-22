'use strict';
// Only the stand-alone app loads this. It cannot reach Claude itself, so a question is
// handed to the Claude app and the answer is pasted back.
const Handoff = (() => {
  const link = t => 'https://claude.ai/new?q=' + encodeURIComponent(t);
  const copy = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };
  const read = async () => { try { return await navigator.clipboard.readText(); } catch { return ''; } };
  const json = t => {
    const s = String(t || '').replace(/[\u201c\u201d]/g, '"').replace(/\u00a0/g, ' '), raw = String(t || '');
    for (const x of [raw, s]) { const a = x.indexOf('{'), b = x.lastIndexOf('}'); if (a >= 0 && b > a) try { return JSON.parse(x.slice(a, b + 1)); } catch {} }
    return null;
  };
  // One question, one pasted answer. want(text) returns the value, or null if it is not usable.
  function ask(prompt, want) {
    return new Promise((ok, no) => {
      const d = document.createElement('dialog'); d.className = 'hand';
      d.innerHTML = `<div class="head"><h2>Ask Claude</h2><button class="alt" data-h="close">Close</button></div><ol class="steps" style="margin-top:18px"><li><a class="btn" data-h="go" target="_blank" rel="noopener">Open Claude</a><p class="soft">The question is copied too. If the box is empty, paste it in, then send.</p></li><li>Copy Claude’s answer and come back here.</li><li><button data-h="paste">Paste the answer</button></li></ol><details><summary>Paste it by hand instead</summary><textarea rows="4" aria-label="Claude’s answer"></textarea><button class="alt" data-h="use" style="margin-top:10px">Use this</button></details><p class="soft" role="status"></p>`;
      d.querySelector('a').href = link(prompt); document.body.append(d); d.showModal();
      const end = (f, v) => { d.close(); d.remove(); f(v); }, note = t => d.querySelector('[role=status]').textContent = t;
      const take = t => { const v = want(t); v ? end(ok, v) : note('That does not look like Claude’s answer. Copy the whole answer and try again.'); };
      d.addEventListener('cancel', () => { d.remove(); no({ code: 'closed' }); });
      d.addEventListener('click', async e => {
        e.stopPropagation();
        const h = e.target.closest('[data-h]')?.dataset.h;
        if (h === 'close') end(no, { code: 'closed' });
        if (h === 'go') copy(prompt);
        if (h === 'use') take(d.querySelector('textarea').value);
        if (h === 'paste') { const t = await read(); if (t) take(t); else { d.querySelector('details').open = true; note('Your phone did not allow that. Paste it into the box instead.'); } }
      });
    });
  }
  const sampler = async (prompt, o) => { const text = await ask(prompt, t => { t = t.trim(); return t && t !== prompt.trim() ? t : null; }); o?.onText?.({ text }); return { text }; };
  sampler.json = p => ask(p + '\nPut the JSON in one code block so I can copy it.', json);
  sampler.limits = async () => ({ webSearch: false });
  return { link, copy, read, json, sampler };
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
navigator.storage?.persist?.().catch?.(() => {});
