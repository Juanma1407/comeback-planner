/* The coach: decides today's target from what you actually did before.
   Method: "double progression". Stay at a weight until your first set reaches the
   top of the rep range, then add weight and build the reps up again. */
(function(){
const A=window.APP;
const LOWER=['quads','hamstrings','glutes','lowerback'];
const kg=()=>A.S.settings.unit==='kg';
const stepFor=x=>{const big=LOWER.includes(x.primary)&&(x.equipment==='barbell'||x.equipment==='machine'||x.equipment==='smith'||x.equipment==='other');return kg()?(big?5:2.5):(big?10:5)};
const snap=(w,x)=>{const s=kg()?2.5:5;return Math.max(0,Math.round(w/s)*s)};
const range=(target,type)=>{const t=String(target||'').split('×').pop(),n=(t.match(/\d+/g)||[]).map(Number);
  return n.length?[n[0],n[1]||n[0]]:type==='time'?[30,60]:[8,12]};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const U=()=>A.S.settings.unit;
/* heavy free-weight lifts where failing a rep can trap you under the bar */
const SPOT=/bench press|close grip|floor press|back squat|front squat|paused squat|box squat|zercher|skull|jm press/i;
A.safety=x=>(x.equipment==='barbell'&&SPOT.test(x.name))?'Heavy bar over you: use safety pins or a spotter, or stop one rep short of failure.':'';

/* target = e.g. "4 × 8-10". Returns null when there is nothing sensible to coach. */
A.coach=(exId,target,date=A.ymd(),skip)=>{
  const x=A.ex(exId),t=x.type;if(t==='cardio'||t==='rounds')return null;
  const[lo,hi]=range(target,t),h=A.history(exId,A.real().filter(s=>s.id!==skip&&s.date<=date)),last=h[h.length-1];
  const unit=t==='time'?'seconds':'reps';
  if(!last)return{first:true,w:'',r:t==='time'?lo:lo,lo,hi,head:'First time: find your weight',
    why:t==='wr'?`Pick a weight you think you can lift about ${hi} times. Take set 1 close to your limit and I will set the next one.`:`Do as many good ${unit} as you can, and I will build from there.`,expect:''};
  const sets=last.sets,w=t==='assist'?Math.min(...sets.map(s=>+s.w||0)):Math.max(...sets.map(s=>+s.w||0)),
    at=sets.filter(s=>(+s.w||0)===w),first=+at[0].r||0,least=Math.min(...at.map(s=>+s.r||0)),step=stepFor(x);
  const label=(W,R)=>t==='time'?`${R} seconds`:t==='bw'?(W?`+${W} ${U()} × ${R}`:`${R} reps`):t==='assist'?`${W} ${U()} assistance × ${R}`:`${W} ${U()} × ${R}`;
  const out=(W,R,why,tag)=>({w:t==='time'?'':W,r:R,lo,hi,why,tag,head:label(W,R),
    expect:sets.length>1&&tag!=='first'?`Expect later sets to drop a rep or two when you take set 1 to failure. That is normal.`:''});
  const lastTxt=`${label(w,first)} on ${A.short(last.date)}`;
  if(A.daysAgo(last.date)>21&&t==='wr'&&w)return out(snap(w*.9,x),clamp(first,lo,hi),`It has been ${A.daysAgo(last.date)} days. Start about 10% lighter than ${lastTxt} and build back.`,'back');
  if(t==='time')return out(0,first+5,`You held ${first} seconds last time. Add 5.`,'up');
  if(first>=hi&&least>=Math.min(lo,first)){
    if(t==='assist'){if(w<=0)return out(0,first+1,`No assistance left to remove. Add a rep.`,'up');return out(Math.max(0,w-step),lo,`You got ${first}, the top of ${lo}-${hi}. Use ${step} ${U()} less help.`,'up')}
    if(t==='bw'&&!w&&hi>=15)return out(0,first+1,`You got ${first} last time. One more.`,'up');
    if(t==='bw'&&!w)return out(step,lo,`You got ${first} reps with bodyweight. Add ${step} ${U()} with a belt or a dumbbell between your feet.`,'up');
    const nw=w+step,e=A.e1rm(w,Math.min(first,12)),est=t==='wr'&&e?clamp(Math.floor(30*(e/nw-1)),lo,hi):lo;
    return out(nw,est,`Up ${step} ${U()}: you got ${first} reps with ${w}, the top of your ${lo}-${hi} range. About ${est} reps is a good result today.`,'up');}
  /* three sessions at the same weight with no extra rep */
  const three=h.slice(-3),same=three.length===3&&three.every(s=>Math.max(...s.sets.map(y=>+y.w||0))===w);
  if(t==='wr'&&w&&same){const reps=three.map(s=>+s.sets.find(y=>(+y.w||0)===w).r||0);
    if(reps[2]<=reps[0]&&reps[1]<=reps[0]&&reps[0]<hi)return out(snap(w*.9,x),hi,`No new reps at ${w} ${U()} for three sessions. Drop about 10%, hit ${hi} clean reps, then climb past it.`,'reset');}
  if(first<lo-1&&t==='wr'&&w>step){const nw=Math.max(step,snap(w*.92,x));if(nw<w)return out(nw,lo,`${first} reps was under your ${lo}-${hi} range. Go a little lighter and get at least ${lo}.`,'down');}
  if(first>=hi)return out(w,hi,`Set 1 reached ${first}, but a later set fell under ${lo}. Stay here until every set gets ${lo}.`,'hold');
  const aim=Math.min(hi,first+1);
  return out(w,aim,`Same weight. You got ${first} last time; get ${aim}. At ${hi} you move up.`,'hold');
};

/* advice for the next set, based on the set you have just done */
A.coachNext=e=>{const x=A.ex(e.exId);if(x.type!=='wr')return'';const done=A.work(e),s=done[done.length-1];
  if(!s||!e.sets.some(y=>!y.done&&!y.warm))return'';const[lo,hi]=range(e.target,x.type),r=+s.r,w=+s.w,step=stepFor(x);if(!w)return'';
  if(r>=hi+3)return`${r} reps is well over the range. Try ${w+step} ${U()} next set.`;
  if(r<lo-1&&w>step)return`Only ${r} reps. Try ${Math.min(w-step,snap(w*.9,x))} ${U()} to stay in ${lo}-${hi}.`;
  return`Stay at ${w} ${U()}. Get as many clean reps as you can; ${Math.max(1,r-2)} or more is solid.`;};
})();
