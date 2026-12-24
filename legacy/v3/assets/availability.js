'use strict';
// A successful HTTP response or a loaded manifest alone never qualifies a stream.
const freshFor=30*60*1000;
const reportKey=c=>c.checkKey||(c.checkKey=keyFor(c.url));
const lastTried=new Map();
let reports={},batch=null,checkSummary='',newLinks=new Set(),selection=[];
function restoreReports(){
 const now=Date.now();
 for(const [key,r] of Object.entries(get('reports',{})))if(r&&r.at<=now&&now-r.at<freshFor)reports[key]=r
}
function availability(c){
 if(!c?.url)return '';
 const r=reports[reportKey(c)],age=r?Date.now()-r.at:Infinity;
 return age>=0&&age<freshFor?r.state:''
}
function report(c,state){
 if(!c?.url||c.id==='test')return;
 const key=reportKey(c),old=reports[key],now=Date.now();
 if(state==='yes'&&old?.state==='yes'&&now-old.at<60000)return;
 reports[key]={state,at:now};set('reports',reports);
}
function verified(c){return availability(c)==='yes'}
function visibleChannel(c){
 return prefs.availableOnly?verified(c):!(prefs.hideFailed&&availability(c)==='failed')
}
function showReport(c){
 const state=availability(c);
 if(state==='yes')return `<span class="verified">${ic('CircleCheck')}Played ${tm(reports[reportKey(c)].at)} MYT</span>`;
 if(state==='failed')return '<span class="unconfirmed">Couldn’t play recently</span>';
 if(newLinks.has(c.url))return '<span class="verified">New in this update</span>';
 return ''
}
function observePlayback(v,c){
 let previous=null;
 return ()=>{
  if(v.paused||v.seeking||v.ended||v.readyState<2||!Number.isFinite(v.currentTime))return false;
  if(c.group!=='Radio'&&!(v.videoWidth>0&&v.videoHeight>0))return false;
  const delta=v.currentTime-previous;
  if(previous===null||delta<0||delta>5){previous=v.currentTime;return false}
  if(delta<.4)return false;
  previous=v.currentTime;return true
 }
}
// Only user-requested checks of direct public video. Never test personal imports,
// provider login pages or radio in the background.
function checkable(c){
 return !!(c.url&&!c.custom&&c.group!=='Radio'&&!c.genres?.includes('Music')&&/\.m3u8($|[?#])/i.test(c.url))
}
function testChannel(c,job){
 return new Promise(resolve=>{
  const v=document.createElement('video'),advancing=observePlayback(v,c);
  let timer,engine,done=false,moving=false;
  v.playsInline=true;v.muted=true;v.defaultMuted=true;v.preload='auto';
  v.className='probeVideo';v.setAttribute('aria-hidden','true');v.setAttribute('playsinline','');
  document.body.appendChild(v);
  function finish(state){
   if(done)return;done=true;clearTimeout(timer);
   v.onerror=v.onplaying=v.ontimeupdate=null;job.cancel=null;
   engine?.destroy();v.pause();v.removeAttribute('src');v.load();v.remove();resolve(state)
  }
  job.cancel=()=>finish('stopped');
  v.onplaying=()=>{moving=true;advancing()};
  v.ontimeupdate=()=>{if(moving&&advancing())finish('yes')};
  v.onerror=()=>finish('failed');
  timer=setTimeout(()=>finish('unknown'),10500);
  const resume=()=>{
   if(done)return;
   v.play().catch(err=>{if(err.name!=='AbortError')finish(err.name==='NotAllowedError'?'blocked':'failed')})
  };
  try{
   if(!v.canPlayType('application/vnd.apple.mpegurl')&&typeof Hls!=='undefined'&&Hls.isSupported()){
    engine=new Hls({enableWorker:false,maxBufferLength:4,maxMaxBufferLength:6,backBufferLength:0,startLevel:0,manifestLoadingMaxRetry:0});
    engine.on(Hls.Events.ERROR,(_,err)=>{if(err.fatal)finish('failed')});
    engine.on(Hls.Events.MANIFEST_PARSED,resume);
    engine.loadSource(c.url);engine.attachMedia(v)
   }else{v.src=c.url;resume()}
  }catch{finish('unknown')}
 })
}
function stopChecks(){
 if(!batch)return;
 batch.stopped=true;batch.cancel?.()
}
function checkOptions(){
 const pool=selection.filter(checkable);
 if(!pool.length){toast('Select public video channels for checks. Other streams can be tested by watching.');return}
 const n=Math.min(8,pool.length);
 show('Check channels',`<div class="stack"><p>Try ${n} direct video ${n===1?'feed':'feeds'} from this selection, one at a time. Short muted samples use data and contact broadcasters. Wi-Fi is recommended.</p><p>Only video that starts and advances here counts. A successful check turns on Available only. Results expire after 30 minutes. Some devices require a tap on the actual channel.</p>${button('beginCheck','','Check '+n+' now','btn primary')}${button('close','','Cancel','text-btn')}</div>`)
}
function checkBar(){
 return `<div class="checkPanel"><div class="row spread"><div class="row checkTitle">${ic('Signal')}<div><b>Available only</b><small>Played here in the last 30 minutes</small></div></div>${toggleButton('availableOnly','Available only')}</div><div class="row spread checkLine"><small id="sample-status" role="status"></small>${button('batch','','Check channels','link')}</div></div>`
}
function updateChecks(){
 const status=$('#sample-status'),action=$('[data-a="batch"]');
 if(!status||!action)return;
 const n=selection.filter(verified).length;
 status.textContent=batch?'Checking '+batch.step+' of '+batch.total+' · '+batch.name:checkSummary||(fmt(n)+' played in this selection');
 action.textContent=batch?'Stop check':'Check channels';
 action.disabled=!batch&&!selection.some(checkable);
 for(const b of $$('#results [data-a="batch"]'))b.disabled=!!batch
}
async function checkBatch(){
 if(batch)return;
 const all=selection.filter(checkable);
 if(!all.length)return;
 const stamp=c=>Math.max(reports[reportKey(c)]?.at||0,lastTried.get(reportKey(c))||0);
 const plan=all.sort((a,b)=>stamp(a)-stamp(b)).slice(0,8);
 closeDialog();if(playing)stop();
 const job=batch={step:0,total:plan.length,stopped:false,ok:0,unknown:0,failed:0};
 checkSummary='';
 for(const c of plan){
  if(job.stopped||document.hidden)break;
  job.step++;job.name=c.name;updateChecks();
  let state;
  try{state=await testChannel(c,job)}catch{state='unknown'}
  if(!job.stopped&&state!=='blocked')lastTried.set(reportKey(c),Date.now());
  if(state==='stopped'||job.stopped)break;
  if(state==='blocked'){job.blocked=true;break}
  if(state==='yes'){report(c,state);job.ok++}
  else if(state==='failed'&&navigator.onLine!==false){report(c,state);job.failed++}
  else job.unknown++;
  if(tab==='Live TV')results()
 }
 batch=null;
 checkSummary=job.blocked?'Tap a channel to test it on this device.':(job.stopped?'Stopped · ':'')+job.ok+' played'+(job.failed?' · '+job.failed+' failed':'')+(job.unknown?' · '+job.unknown+' inconclusive':'');
 if(tab==='Live TV'){
  if(job.ok&&!job.stopped&&!prefs.availableOnly){prefs.availableOnly=true;set('prefs',prefs);library()}
  else{results();updateChecks()}
 }
 toast(checkSummary)
}
function markUpdates(before,rows){
 const existing=new Set(before.map(c=>c.url));
 newLinks=new Set(rows.map(r=>r[3]).filter(url=>!existing.has(url)))
}

