// Comeback Planner studio. Supabase > Edge Functions > Deploy a new function > Via Editor. Name it: studio
// Secrets it reads (Edge Functions > Secrets). They stay on the server and never reach the app:
//   EDIT_URL, EDIT_TOKEN   the "Video editor" scheduled task's fire URL and token
//   BUFFER_KEY             a Buffer API key, for posting and for the views and likes
//   CANVAS_URL             your college's Canvas address, e.g. https://school.instructure.com
//   CANVAS_TOKEN           an access token from Canvas > Account > Settings (grades and assignments)
//   CANVAS_FEED            only if your college does not allow tokens: the Canvas calendar feed address (due dates)
// Turn "Verify JWT" OFF for this function: it checks who is asking by itself, and the timed reminders need to get in.
const env = (k: string) => Deno.env.get(k) || "";
const URL_ = env("SUPABASE_URL");
const KEY = (() => { try { return JSON.parse(env("SUPABASE_SECRET_KEYS")).default || ""; } catch { return ""; } })() || env("SUPABASE_SERVICE_ROLE_KEY");
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const say = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Stop extends Error {}
const NETS = ["tiktok", "instagram", "youtube"];

async function admin(path: string, method = "GET", body?: unknown, prefer = "return=representation") {
  const r = await fetch(URL_ + path, { method, headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json", Prefer: prefer }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status + " " + t.slice(0, 160));
  return t ? JSON.parse(t) : null;
}
const jobOf = async (uid: string, vid: string) => (await admin(`/rest/v1/studio_jobs?user_id=eq.${uid}&video_id=eq.${encodeURIComponent(vid)}`))[0];
const setJob = (id: string, o: Record<string, unknown>) => admin(`/rest/v1/studio_jobs?id=eq.${id}`, "PATCH", { ...o, updated_at: new Date().toISOString() });
const sign = async (path: string, secs: number) => URL_ + "/storage/v1" + (await admin("/storage/v1/object/sign/studio/" + path, "POST", { expiresIn: secs })).signedURL;
const text = (v: unknown, n: number) => String(v ?? "").slice(0, n);

async function gql(query: string, variables: Record<string, unknown>) {
  const r = await fetch("https://api.buffer.com", { method: "POST", headers: { Authorization: "Bearer " + env("BUFFER_KEY"), "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors) throw new Stop("Buffer said: " + text(j.errors?.[0]?.message || r.status, 160));
  return j.data;
}
async function channels() {
  const org = (await gql("query{account{organizations{id}}}", {})).account.organizations[0]?.id;
  if (!org) throw new Stop("Buffer has no organization yet. Open Buffer once and finish signing up.");
  const list = (await gql("query($o:OrganizationId!){channels(input:{organizationId:$o}){id name service}}", { o: org })).channels;
  return { org, list: list.filter((c: { service: string }) => NETS.includes(c.service)) };
}

// Sends the clips and the plan for one video to the editor.
async function edit(uid: string, b: Record<string, any>) {
  if (!env("EDIT_URL") || !env("EDIT_TOKEN")) throw new Stop("Editing is not connected yet.");
  if (!/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/.test(env("EDIT_URL"))) throw new Stop("EDIT_URL is not the address of the editing task.");
  const v = b.video || {}, vid = text(v.id, 60);
  const clips = (Array.isArray(b.clips) ? b.clips : []).slice(0, 20);
  if (!vid || !clips.length) throw new Stop("Upload a clip first.");
  if (clips.some((c: { path: string }) => !String(c.path).startsWith(uid + "/clips/") || String(c.path).includes(".."))) throw new Stop("That clip is not yours.");
  const old = await jobOf(uid, vid);
  if (old && (old.status === "queued" || old.status === "editing") && Date.now() - Date.parse(old.updated_at) < 90 * 6e4) return { ok: true, already: true };
  if (old?.posts?.length) throw new Stop("Take it off the schedule first, then edit it again.");
  const job = old || (await admin("/rest/v1/studio_jobs", "POST", { user_id: uid, video_id: vid }))[0];
  await setJob(job.id, { status: "queued", step: "Waiting for the editor" });
  const final = `${uid}/final/${job.id}-${Date.now().toString(36)}.mp4`;
  try {
    const pass = crypto.randomUUID() + crypto.randomUUID();
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pass)))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await admin("/rest/v1/studio_passes?on_conflict=job_id", "POST", { job_id: job.id, hash, final_path: final, until: new Date(Date.now() + 3 * 36e5).toISOString() }, "resolution=merge-duplicates");
    const up = await admin("/storage/v1/object/upload/sign/studio/" + final, "POST", {});
    const work = {
      job: job.id, pass, report_url: URL_ + "/rest/v1/rpc/studio_report", apikey: text(b.apikey, 400), upload_url: URL_ + "/storage/v1" + up.url,
      video: { title: text(v.t, 200), hook: text(v.hook, 300), script: text(v.script, 6000), editing_notes: text(v.look, 2000), caption: text(v.caption, 2000), changes_asked_for: text(b.note, 1000) },
      clips: await Promise.all(clips.map(async (c: Record<string, unknown>) => ({ name: text(c.t, 200), how: text(c.how, 300), url: await sign(String(c.path), 6 * 3600) }))),
    };
    const r = await fetch(env("EDIT_URL"), { method: "POST", headers: { Authorization: "Bearer " + env("EDIT_TOKEN"), "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01", "Content-Type": "application/json" }, body: JSON.stringify({ text: JSON.stringify(work) }) });
    if (!r.ok) throw new Stop(r.status === 429 ? "The editor is busy. Try again in an hour." : r.status === 401 ? "The editing token is wrong or was replaced." : "The editor could not start (" + r.status + ").");
  } catch (e) {
    await setJob(job.id, { status: "failed", step: e instanceof Stop ? e.message : "The editor could not start." });
    throw e;
  }
  return { ok: true };
}

const CREATE = "mutation($i:CreatePostInput!){createPost(input:$i){...on PostActionSuccess{post{id}} ...on MutationError{message}}}";
const EDIT = "mutation($i:EditPostInput!){editPost(input:$i){...on PostActionSuccess{post{id}} ...on MutationError{message}}}";
const DROP = "mutation($i:DeletePostInput!){deletePost(input:$i){...on DeletePostSuccess{id} ...on MutationError{message}}}";
function due(at: unknown) {
  const t = Date.parse(String(at));
  if (!(t > Date.now() + 60e3)) throw new Stop("Choose a time in the future.");
  return new Date(t).toISOString();
}
// Hands the finished video to Buffer, which posts it at the chosen time even if every device is off.
async function post(uid: string, b: Record<string, any>) {
  const job = await jobOf(uid, text(b.video_id, 60));
  if (!job?.final_path) throw new Stop("The finished video is not here yet.");
  if (job.status !== "done") throw new Stop("Wait until the new edit is finished.");
  const at = due(b.at), nets = NETS.filter((n) => (b.nets || []).includes(n) && !job.posts.some((p: { net: string }) => p.net === n));
  if (!nets.length) throw new Stop("Choose where to post it.");
  const { org, list } = await channels(), none = nets.filter((n) => !list.some((c: { service: string }) => c.service === n));
  if (none.length) throw new Stop("Connect " + none.join(" and ") + " in Buffer first.");
  const r = await fetch("https://uploads.buffer.com/uploads/url", { method: "POST", headers: { Authorization: "Bearer " + env("BUFFER_KEY"), "Content-Type": "application/json", Prefer: "wait=50" }, body: JSON.stringify({ url: await sign(job.final_path, 3600), metadata: { filename: "video.mp4", organizationId: org } }) });
  let a = await r.json().catch(() => ({}));
  if (!r.ok || !a.id) throw new Stop("Buffer could not take the video: " + text(a.error || r.status, 140));
  for (let i = 0; i < 4 && a.status === "processing"; i++) {
    await new Promise((f) => setTimeout(f, 5000 * (i + 1)));
    a = (await gql("query($i:AssetsInput!){assets(input:$i){edges{node{id status}}}}", { i: { organizationId: org, ids: [a.id] } })).assets.edges[0]?.node || a;
  }
  if (a.status !== "ready") throw new Stop("Buffer is still reading the video. Try again in a minute.");
  const caption = text(b.caption, 2000), title = text(b.title, 95), posts = [...job.posts], bad: string[] = [];
  for (const n of nets) {
    const metadata = n === "instagram" ? { instagram: { type: "reel", shouldShareToFeed: true } } : n === "youtube" ? { youtube: { title, categoryId: "22", type: "short", privacy: "public", madeForKids: false } } : undefined;
    try {
      const o = (await gql(CREATE, { i: { channelId: list.find((c: { service: string }) => c.service === n).id, text: caption, schedulingType: "automatic", mode: "customScheduled", dueAt: at, assets: [{ video: { id: a.id } }], ...(metadata ? { metadata } : {}) } })).createPost;
      if (!o.post) throw new Stop(o.message);
      posts.push({ net: n, id: o.post.id, state: "scheduled" });
      await setJob(job.id, { posts, post_at: at });
    } catch (e) { bad.push(n + ": " + (e instanceof Stop ? e.message : "no answer")); }
  }
  if (bad.length) throw new Stop(bad.join(". "));
  return { ok: true };
}
async function move(uid: string, b: Record<string, any>) {
  const job = await jobOf(uid, text(b.video_id, 60)), at = due(b.at);
  if (!job?.posts?.length) throw new Stop("It is not scheduled.");
  for (const p of job.posts) { const o = (await gql(EDIT, { i: { id: p.id, mode: "customScheduled", dueAt: at } })).editPost; if (!o.post) throw new Stop(p.net + ": " + o.message); }
  await setJob(job.id, { post_at: at });
  return { ok: true };
}
async function unpost(uid: string, b: Record<string, any>) {
  const job = await jobOf(uid, text(b.video_id, 60)); let left = job?.posts || [];
  for (const p of [...left]) {
    const o = (await gql(DROP, { i: { id: p.id } })).deletePost;
    if (!o.id) throw new Stop(p.net + ": " + o.message);
    left = left.filter((q: { id: string }) => q.id !== p.id); await setJob(job.id, { posts: left, ...(left.length ? {} : { post_at: null }) });
  }
  return { ok: true };
}
// Asks Buffer what really happened to posts whose time has come, then collects views, likes and comments.
type P = { net: string; id: string; state: string; link?: string; why?: string; m?: Record<string, number>; at?: string };
async function check(uid: string) {
  const all: { id: string; posts: P[]; post_at: string }[] = await admin(`/rest/v1/studio_jobs?user_id=eq.${uid}&post_at=lt.${new Date().toISOString()}&select=id,posts,post_at`);
  const touched = new Set<string>();
  for (const j of all) for (const p of j.posts) if (p.state === "scheduled") {
    const o = (await gql("query($i:PostInput!){post(input:$i){status externalLink error{message}}}", { i: { id: p.id } })).post;
    if (o?.status === "sent") { p.state = "sent"; p.link = o.externalLink || ""; touched.add(j.id); }
    else if (o?.status === "error") { p.state = "error"; p.why = text(o.error?.message, 200); touched.add(j.id); }
  }
  for (const j of all) if (touched.has(j.id)) await setJob(j.id, { posts: j.posts });
  touched.clear();
  // Buffer keeps counting for 30 to 90 days, so older posts keep their last numbers.
  const want = new Map<string, [P, string]>();
  for (const j of all) if (Date.now() - Date.parse(j.post_at) < 95 * 864e5) for (const p of j.posts) if (p.state === "sent") want.set(p.id, [p, j.id]);
  if (want.size) {
    const { org, list } = await channels();
    for (let after: string | null = null, n = 0; n < 5; n++) {
      const d: any = (await gql("query($i:PostsInput!,$a:String){posts(first:50,after:$a,input:$i){edges{node{id externalLink metrics{type value} metricsUpdatedAt}} pageInfo{endCursor hasNextPage}}}", { i: { organizationId: org, filter: { status: ["sent"], channelIds: list.map((c: { id: string }) => c.id) }, sort: [{ field: "dueAt", direction: "desc" }] }, a: after })).posts;
      for (const { node: x } of d.edges) {
        const w = want.get(x.id); if (!w || !x.metrics) continue;
        const v = (k: string) => Math.max(0, Number(x.metrics.find((m: { type: string }) => m.type === k)?.value) || 0);
        w[0].m = { views: v("views") || v("impressions") || v("reach"), likes: v("reactions"), comments: v("comments"), shares: v("shares") + v("reposts"), saves: v("saves"), watch: Math.round(v("averageTimeWatched") * 10) / 10 };
        w[0].at = x.metricsUpdatedAt || ""; if (x.externalLink) w[0].link = x.externalLink; touched.add(w[1]);
        want.delete(x.id);
      }
      if (!want.size || !d.pageInfo?.hasNextPage) break;
      after = d.pageInfo.endCursor;
    }
  }
  for (const j of all) if (touched.has(j.id)) await setJob(j.id, { posts: j.posts });
  return { ok: true };
}

/* ---------- Canvas: classes, what each assignment is worth, due dates and grades. Read only. ---------- */
const plain = (h: unknown) => String(h ?? "").replace(/<(br|\/p|\/li|\/tr|\/h\d|\/div)[^>]*>/gi, "\n").replace(/<\/t[dh]>/gi, "  ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
const nOrNull = (v: unknown) => v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
async function canvasAll(path: string) {
  let base: URL; try { base = new URL(env("CANVAS_URL").includes("://") ? env("CANVAS_URL") : "https://" + env("CANVAS_URL")); } catch { throw new Stop("CANVAS_URL is not a web address."); }
  if (base.protocol !== "https:") throw new Stop("CANVAS_URL must start with https.");
  const out: any[] = []; let next: string | null = base.origin + "/api/v1" + path;
  for (let n = 0; next && n < 10; n++) {
    const r: Response = await fetch(next, { headers: { Authorization: "Bearer " + env("CANVAS_TOKEN"), Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    if (r.status === 401) throw new Stop("Canvas did not accept the token. It may have expired, so make a new one.");
    if (!r.ok) throw new Stop("Canvas answered with an error (" + r.status + ").");
    const j = await r.json().catch(() => { throw new Stop("That address did not answer like Canvas. Check CANVAS_URL."); });
    if (!Array.isArray(j)) throw new Stop("That address did not answer like Canvas. Check CANVAS_URL.");
    out.push(...j);
    const m: RegExpMatchArray | undefined = (r.headers.get("link") || "").split(",").map((x) => x.match(/<([^>]+)>;\s*rel="next"/)).find(Boolean) as RegExpMatchArray | undefined;
    next = m && new URL(m[1]).origin === base.origin ? m[1] : null; // the token only ever goes to your own Canvas
  }
  return out;
}
async function canvasRead() {
  const list = (await canvasAll("/courses?enrollment_state=active&include[]=total_scores&include[]=term&include[]=syllabus_body&per_page=50")).filter((c) => c && c.name && !c.access_restricted_by_date && !(c.term?.end_at && Date.parse(c.term.end_at) < Date.now() - 14 * 864e5));
  return await Promise.all(list.slice(0, 20).map(async (c) => {
    const e = (c.enrollments || []).find((x: { type: string }) => /student/i.test(x.type)) || {}, base = { id: String(c.id), code: text(c.course_code, 80), name: text(c.name, 160), start: c.start_at || c.term?.start_at || null, end: c.end_at || c.term?.end_at || null, weighted: !!c.apply_assignment_group_weights, score: nOrNull(e.computed_current_score), syllabus: plain(c.syllabus_body).slice(0, 20000) };
    try {
      const gs = await canvasAll(`/courses/${c.id}/assignment_groups?include[]=assignments&include[]=submission&per_page=100`);
      return { ...base, groups: gs.map((g) => ({ name: text(g.name, 80), weight: nOrNull(g.group_weight) || 0, items: (g.assignments || []).filter((a: any) => a.published !== false).map((a: any) => { const q = a.submission || {}; return { id: String(a.id), t: text(a.name, 160), due: a.due_at || null, pts: nOrNull(a.points_possible) || 0, got: nOrNull(q.score), state: text(q.workflow_state, 20), sent: !!q.submitted_at, ex: !!q.excused, missing: !!q.missing, omit: !!a.omit_from_final_grade, url: text(a.html_url, 300) }; }) })) };
    } catch (x) { if (x instanceof Stop && /token/.test(x.message)) throw x; return { ...base, groups: [], err: true }; }
  }));
}
// The calendar feed knows due dates only.
async function feedRead() {
  const u = new URL(env("CANVAS_FEED")); if (!/^(https|webcal):$/.test(u.protocol)) throw new Stop("CANVAS_FEED is not a web address."); 
  const r = await fetch(u.href.replace(/^webcal/, "https"), { signal: AbortSignal.timeout(20000) }), body = await r.text();
  if (!r.ok || !body.includes("BEGIN:VCALENDAR")) throw new Stop("The Canvas calendar feed did not open. Copy its address again.");
  const by: Record<string, any> = {};
  for (const ev of body.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
    const f = (k: string) => (ev.match(new RegExp("^" + k + "[^:\\r\\n]*:(.*)$", "m"))?.[1] || "").trim().replace(/\\n/g, " ").replace(/\\([,;\\])/g, "$1");
    const id = f("UID").match(/assignment-(?:override-)?(\d+)/)?.[1], m = f("SUMMARY").match(/^(.*?)\s*\[([^\]]+)\]\s*$/), d = f("DTSTART"); if (!id || !m || !d) continue;
    const due = d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(9, 11)}:${d.slice(11, 13)}:00Z`;
    (by[m[2]] ||= { id: "f-" + m[2].replace(/\W+/g, "-").slice(0, 60), code: text(m[2], 80), name: text(m[2], 160), start: null, end: null, weighted: false, score: null, syllabus: "", feed: true, groups: [{ name: "Assignments", weight: 0, items: [] }] }).groups[0].items.push({ id, t: text(m[1], 160), due, pts: 0, got: null, state: "", sent: false, ex: false, missing: false, omit: false, url: "" });
  }
  return Object.values(by);
}
const hasCanvas = () => !!(env("CANVAS_URL") && env("CANVAS_TOKEN")) || !!env("CANVAS_FEED");
async function canvas(uid: string) {
  if (!hasCanvas()) return;
  let data: Record<string, unknown>;
  try { data = { courses: env("CANVAS_TOKEN") ? await canvasRead() : await feedRead(), err: "" }; }
  catch (e) { const old = (await admin(`/rest/v1/studio_sync?user_id=eq.${uid}&kind=eq.canvas&select=data`))[0]?.data; if (!(e instanceof Stop)) console.error(e); data = { ...(old || { courses: [] }), err: e instanceof Stop ? e.message : "Canvas did not answer. It will be tried again." }; }
  await admin("/rest/v1/studio_sync?on_conflict=user_id,kind", "POST", { user_id: uid, kind: "canvas", data, at: new Date().toISOString() }, "resolution=merge-duplicates");
}

/* ---------- Reminders on the phone, even when the planner is closed (Web Push, RFC 8291 and 8292). ---------- */
const enc = new TextEncoder(), b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un64 = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const vault = async (name: string) => (await admin(`/rest/v1/studio_vault?name=eq.${name}&select=value`))[0]?.value || "";
async function pushKeys() {
  let v = await vault("push");
  if (!v) {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
    await admin("/rest/v1/studio_vault?on_conflict=name", "POST", { name: "push", value: JSON.stringify(await crypto.subtle.exportKey("jwk", k.privateKey)) }, "resolution=ignore-duplicates");
    v = await vault("push");
  }
  const j = JSON.parse(v); return { jwk: j, pub: b64(cat(new Uint8Array([4]), un64(j.x), un64(j.y))) };
}
const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]), n * 8));
async function push(sub: { endpoint: string; p256dh: string; auth: string }, msg: unknown) {
  const u = new URL(sub.endpoint);
  if (u.protocol !== "https:" || !/(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname)) return 410;
  const { jwk, pub } = await pushKeys(), me = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", me.publicKey)), theirs = un64(sub.p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, { name: "ECDH", namedCurve: "P-256" }, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(un64(sub.auth), shared, cat(enc.encode("WebPush: info\0"), theirs, mine), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16) as BufferSource, "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12) as BufferSource }, key, cat(enc.encode(JSON.stringify(msg)), new Uint8Array([2])) as BufferSource));
  const head = b64(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))) + "." + b64(enc.encode(JSON.stringify({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: URL_ })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, d: jwk.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), enc.encode(head));
  const r = await fetch(sub.endpoint, { method: "POST", headers: { Authorization: `vapid t=${head}.${b64(sig)}, k=${pub}`, TTL: "3600", Urgency: "high", "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm" }, body: cat(salt, new Uint8Array([0, 0, 16, 0, 65]), mine, sealed) as BodyInit });
  await r.body?.cancel(); return r.status;
}
async function tellAll(uid: string, msg: { title: string; body: string; url: string; tag: string }) {
  let n = 0;
  for (const s of await admin(`/rest/v1/studio_push?user_id=eq.${uid}`)) {
    try { const c = await push(s, msg); if (c === 404 || c === 410) await admin(`/rest/v1/studio_push?endpoint=eq.${encodeURIComponent(s.endpoint)}`, "DELETE"); else if (c < 300) n++; else console.error("push", c); } catch (e) { console.error(e); }
  }
  return n;
}
async function pull(uid: string) {
  await canvas(uid);
  if (env("BUFFER_KEY")) try { await check(uid); } catch (e) { console.error(e); }
  return { ok: true };
}
// The database calls this once a minute, but only when something is due.
async function tick(b: Record<string, any>) {
  const uid = (await admin("/rest/v1/studio_owner?select=user_id"))[0]?.user_id; if (!uid) return { ok: true };
  const now = new Date().toISOString();
  const due = await admin(`/rest/v1/studio_reminders?user_id=eq.${uid}&sent=is.null&at=lte.${now}`, "PATCH", { sent: now });
  let n = 0; for (const r of due) if (Date.now() - Date.parse(r.at) < 20 * 6e4) n += await tellAll(uid, { title: r.title, body: r.body, url: r.url, tag: r.id });
  await admin(`/rest/v1/studio_reminders?user_id=eq.${uid}&at=lt.${new Date(Date.now() - 2 * 864e5).toISOString()}`, "DELETE");
  if (b.pull) await pull(uid);
  return { ok: true, sent: n };
}

export async function handle(q: Request): Promise<Response> {
  if (q.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const key = q.headers.get("x-tick");
    if (key) { if (key.length < 30 || key !== await vault("tick")) return say({ error: "No." }, 401); return say(await tick(await q.json())); }
    const me = await fetch(URL_ + "/auth/v1/user", { headers: { Authorization: q.headers.get("Authorization") || "", apikey: q.headers.get("apikey") || "" } });
    const uid = me.ok ? (await me.json()).id : "";
    if (!uid) return say({ error: "Sign in first." }, 401);
    if (!(await admin(`/rest/v1/studio_owner?user_id=eq.${uid}`)).length) return say({ error: "This studio belongs to another account." }, 403);
    const b = await q.json();
    if (b.do === "about") return say({ canvas: hasCanvas() ? (env("CANVAS_TOKEN") ? "full" : "dates") : "", push: (await pushKeys().catch(() => null))?.pub || "", edit: !!(env("EDIT_URL") && env("EDIT_TOKEN")), nets: env("BUFFER_KEY") ? (await channels()).list.map((c: { service: string; name: string }) => ({ net: c.service, name: c.name })) : null });
    if (b.do === "edit") return say(await edit(uid, { ...b, apikey: q.headers.get("apikey") }));
    if (b.do === "pull") return say(await pull(uid));
    if (b.do === "ring") { const n = await tellAll(uid, { title: "Comeback Planner", body: "Reminders work on this phone.", url: "#today", tag: "test" }); if (!n) throw new Stop("No phone answered. Turn reminders off and on again."); return say({ ok: true, sent: n }); }
    if (!env("BUFFER_KEY")) throw new Stop("Posting is not connected yet.");
    if (b.do === "post") return say(await post(uid, b));
    if (b.do === "move") return say(await move(uid, b));
    if (b.do === "unpost") return say(await unpost(uid, b));
    if (b.do === "check") return say(await check(uid));
    return say({ error: "Unknown request." }, 400);
  } catch (e) {
    if (e instanceof Stop) return say({ error: e.message }, 409);
    console.error(e); return say({ error: "The studio server had a problem. Try again." }, 500);
  }
}
if (!env("STUDIO_TEST")) Deno.serve(handle);
