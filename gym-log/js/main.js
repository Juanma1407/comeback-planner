(function(){
const A=window.APP;
A.load();
document.addEventListener('click',e=>{const el=e.target.closest('[data-a]');if(!el)return;const f=A.actions[el.dataset.a];if(f){f(el.dataset,el);navigator.vibrate&&el.classList.contains('tick')&&navigator.vibrate(20)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!A.$('#sheet').hidden)A.actions.close();if((e.key==='Enter'||e.key===' ')&&e.target.matches('.muscle')){e.preventDefault();A.actions.muscle(e.target.dataset)}});
const input=e=>{const el=e.target;if(!el.dataset.in)return;const commit=el.tagName==='SELECT'||el.type==='date';if((e.type==='change')!==commit)return;A.inputs[el.dataset.in](el.value,el.dataset)};
document.addEventListener('input',input);
document.addEventListener('change',e=>{const el=e.target;if(el.dataset.file){const f=el.files[0];if(f)el.dataset.file==='photo'?A.addPhoto(f,el.dataset.k):A.importFile(f);el.value='';return}input(e)});
document.addEventListener('submit',e=>e.preventDefault());
document.addEventListener('visibilitychange',()=>{if(!document.hidden){A.awake();if(!A.$('#sheet').hidden)return;A.render()}});
/* another tab saved: reload so this one cannot overwrite it */
window.addEventListener('storage',e=>{if(e.key==='juanGymLog.v1'){A.load();A.resetCache();A.closeSheet();A.render()}});
A.render();A.loadPhotos();A.awake();
if(A.loadError)A.toast('Saved data could not be read. A copy was kept. Restore from a backup in Settings.');
navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{});
if('serviceWorker'in navigator&&location.protocol.startsWith('http')&&document.querySelector('link[rel=manifest]'))navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
