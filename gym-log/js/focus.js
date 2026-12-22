/* Focus mode: one exercise fills the screen. */
(function(){
const A=window.APP,esc=A.esc,$=A.$;
let on=false,i=0;
const S=()=>A.S,U=()=>A.S.settings.unit;
A.focusOn=()=>on;
const firstOpen=()=>{const l=S().active.entries,n=l.findIndex(e=>e.sets.some(s=>!s.done));return n<0?0:n};
A.actions.focus=d=>{if(!S().active||!S().active.entries.length)return A.toast('Add an exercise first.');i=d&&d.i!=null?+d.i:firstOpen();on=true;A.wakeSound();A.render()};
A.actions.focusOff=()=>{on=false;A.render()};
A.actions.fMove=d=>{i+=+d.n;A.render()};
A.actions.fStep=d=>{const s=S().active.entries[i].sets[+d.j];A.setVal(i,+d.j,d.f,Math.max(0,Math.round(((+s[d.f]||0)+ +d.n)*100)/100));A.render()};

A.drawFocus=()=>{const el=$('#focus'),a=S().active;if(!a||!a.entries.length||a.editing)on=false;
  el.hidden=!on;document.body.classList.toggle('focused',on);if(!on){el.innerHTML='';return}
  i=Math.max(0,Math.min(i,a.entries.length-1));
  const e=a.entries[i],x=A.ex(e.exId),h=A.heads(x.type),j=e.sets.findIndex(s=>!s.done),s=e.sets[j],c=A.coach(e.exId,e.target,a.date,a.id),
    next=a.entries[i+1],rest=A.restState(),tip=A.coachNext(e),done=e.sets.filter(y=>y.done);
  const work=e.sets.filter(y=>!y.warm),setName=s?(s.warm?'Warm-up':`Set ${work.indexOf(s)+1} of ${work.length}`):'All sets done';
  const stepper=(f,label,step)=>`<div class="fstep"><small>${label}</small><div><button data-a="fStep" data-j="${j}" data-f="${f}" data-n="${-step}" aria-label="Less ${label}">−</button><button class="fnum" data-a="pad" data-i="${i}" data-j="${j}" data-f="${f}">${s[f]===''?'–':s[f]}</button><button data-a="fStep" data-j="${j}" data-f="${f}" data-n="${step}" aria-label="More ${label}">+</button></div></div>`;
  const top=el.scrollTop;
  el.innerHTML=`<div class="fwrap">
  <header><button class="icon" data-a="focusOff" aria-label="Leave focus mode">${A.icon('x')}</button><span>Exercise ${i+1} of ${a.entries.length} · <b class="elapsed"></b></span><button class="icon" data-a="info" data-id="${x.id}" aria-label="How to do it">?</button></header>
  <h1>${esc(x.name)}</h1>
  <div class="dots">${e.sets.map(y=>`<i class="${y.done?'on':''}${y===s?' now':''}${y.warm?' warm':''}"></i>`).join('')}</div>
  ${tip?`<div class="coach"><small>Coach · next set</small><p>${esc(tip)}</p></div>`:c&&!done.length?`<div class="coach"><small>Coach · today</small><b>${esc(c.head)}</b><p>${esc(c.why)}</p></div>`:''}
  ${A.safety(x)&&s&&!s.warm?`<p class="warn">⚠ ${A.safety(x)}</p>`:''}
  ${done.length?`<p class="muted center">Done: ${done.map(y=>esc(A.setText(y,x.type))+(y.warm?' (w)':'')).join(' · ')}</p>`:''}
  <div class="fgrow"></div>
  ${rest?`<div class="rest"><i class="restFill"></i><button data-a="rest" data-v="-15">-15</button><div><small>Rest</small><b class="restNum"></b></div><button data-a="rest" data-v="15">+15</button><button data-a="rest" data-v="skip">Skip</button></div>`:''}
  <h3 class="center">${setName}</h3>
  ${s?`${h[0]?stepper('w',h[0],x.type==='cardio'||x.type==='rounds'?.5:U()==='kg'?2.5:5):''}${stepper('r',h[1],1)}
    <button class="btn primary fdone" data-a="done" data-i="${i}" data-j="${j}">${A.icon('check')} Done</button>`
   :`${next?`<button class="btn primary fdone" data-a="fMove" data-n="1">Next exercise</button>`:`<button class="btn primary fdone" data-a="finish">Finish workout</button>`}`}
  <div class="row"><button class="btn" data-a="fMove" data-n="-1"${i?'':' disabled'}>${A.icon('left')} Previous</button><button class="btn" data-a="addSet" data-i="${i}">+ Set</button><button class="btn" data-a="fMove" data-n="1"${next?'':' disabled'}>Next ${A.icon('right')}</button></div>
  <p class="muted center">${next?'Up next: '+esc(A.ex(next.exId).name):'Last exercise'}</p></div>`;
  el.scrollTop=top;A.tick();};
})();
