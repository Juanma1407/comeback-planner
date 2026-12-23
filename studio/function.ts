// Comeback Planner studio. Supabase > Edge Functions > Deploy a new function > Via Editor. Name it: studio
// Secrets it reads (Edge Functions > Secrets). They stay on the server and never reach the app:
//   EDIT_URL, EDIT_TOKEN   the "Video editor" scheduled task's fire URL and token
//   BUFFER_KEY             a Buffer API key, for posting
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
// Asks Buffer what really happened to posts whose time has come.
async function check(uid: string) {
  const jobs = (await admin(`/rest/v1/studio_jobs?user_id=eq.${uid}&post_at=lt.${new Date().toISOString()}&select=id,posts`)).filter((j: { posts: { state: string }[] }) => j.posts.some((p) => p.state === "scheduled"));
  for (const j of jobs) {
    for (const p of j.posts) if (p.state === "scheduled") {
      const o = (await gql("query($i:PostInput!){post(input:$i){status externalLink error{message}}}", { i: { id: p.id } })).post;
      if (o?.status === "sent") { p.state = "sent"; p.link = o.externalLink || ""; }
      else if (o?.status === "error") { p.state = "error"; p.why = text(o.error?.message, 200); }
    }
    await setJob(j.id, { posts: j.posts });
  }
  return { ok: true };
}

export async function handle(q: Request): Promise<Response> {
  if (q.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const me = await fetch(URL_ + "/auth/v1/user", { headers: { Authorization: q.headers.get("Authorization") || "", apikey: q.headers.get("apikey") || "" } });
    const uid = me.ok ? (await me.json()).id : "";
    if (!uid) return say({ error: "Sign in first." }, 401);
    if (!(await admin(`/rest/v1/studio_owner?user_id=eq.${uid}`)).length) return say({ error: "This studio belongs to another account." }, 403);
    const b = await q.json();
    if (b.do === "about") return say({ edit: !!(env("EDIT_URL") && env("EDIT_TOKEN")), nets: env("BUFFER_KEY") ? (await channels()).list.map((c: { service: string; name: string }) => ({ net: c.service, name: c.name })) : null });
    if (b.do === "edit") return say(await edit(uid, { ...b, apikey: q.headers.get("apikey") }));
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
