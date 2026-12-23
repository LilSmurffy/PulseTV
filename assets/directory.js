'use strict';
// Keep the curated directory independent of the user's own imports and storage quota.
const directoryUrl='https://iptv-org.github.io/iptv/index.category.m3u';
const directoryMirror='https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/index.category.m3u';
function directoryRows(text) {
  const streams=new Map();
  let pending=null;
  for(let line of text.split(/\r?\n/)){
    line=line.trim();if(!line)continue;
    if(/^#EXTINF:/i.test(line)){
      const name=line.replace(/^(?:"[^"]*"|[^",])*,/,'').trim();
      const id=/\btvg-id="([^"]*)"/i.exec(line)?.[1]||'';
      const category=/\bgroup-title="([^"]+)"/i.exec(line)?.[1]||'Undefined';
      pending=name&&name!==line&&!/\bhttp-(?:user-agent|referrer|referer)\s*=/i.test(line)
        ?[id.slice(0,120),name.slice(0,160),category.slice(0,50)]:null;
      continue;
    }
    if(/^#(?:EXTVLCOPT|KODIPROP|EXTHTTP)/i.test(line))pending=null;
    if(!pending||line[0]==='#')continue;
    const [id,name,group]=pending;pending=null;
    if(!/^https:\/\//i.test(line)||line.length>1800||line.includes('|'))continue;
    let u;try{u=new URL(line)}catch{continue}
    if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||
       /(^localhost$|\.local$|\.internal$|^(0|10|127|192\.168|169\.254|172\.(1[6-9]|2\d|3[01]))\.)/i.test(u.hostname)||
       !/\.m3u8$/i.test(u.pathname)||u.hash)continue;
    // Omit signed, credential-bearing and unknown query formats from the public snapshot.
    if([...u.searchParams.keys()].some(k=>!/^(id|vid|src|network_id|hd|channel|stream|quality|format|type|service|output|app|protocol|language|ads\.xumo_channelId)$/i.test(k)))continue;
    if(/(?:token|passw(?:or)?d|apikey|auth|hdnts|hmac|signature|secret|key)=/i.test(u.href))continue;
    const link=u.href;
    let row=streams.get(link);
    if(!row){row=[id,name,[],link];streams.set(link,row)}
    for(const label of group.split(';').map(g=>g.trim()).filter(Boolean)){
      if(!row[2].includes(label))row[2].push(label);
    }
  }
  return [...streams.values()].filter(row=>row[2].length);
}
function regionFromId(id){return /\.([a-z]{2})(?:@|$)/i.exec(id)?.[1]?.toUpperCase()||''}
const countries=new Map();
let regionNames;
try{regionNames=new Intl.DisplayNames(['en'],{type:'region'})}catch{}
function countryName(code){
  if(!code)return 'Other regions';
  if(!countries.has(code)){
    let name;
    try{name=regionNames?.of(code)}catch{}
    countries.set(code,name||({MY:'Malaysia',US:'United States',GB:'United Kingdom',ID:'Indonesia',SG:'Singapore'}[code]||code))
  }
  return countries.get(code)
}
function directoryEntries(rows){
  const seen=new Set();
  return rows.map(([tvg,raw,genres,url])=>{
    const code=regionFromId(tvg),country=countryName(code);
    let id='d'+keyFor(tvg||url);if(seen.has(id))id+='_'+keyFor(url);seen.add(id);
    const quality=/\((\d{3,4}p)\)/i.exec(raw)?.[1]||'';
    const name=raw.replace(/\s*\(\d{3,4}p\)/ig,'').replace(/\s*\[(?:Geo-blocked|Not 24\/7|Offline|Geo-restricted)\]/ig,'').trim()||raw;
    const note=(raw.match(/\[(?:Geo-blocked|Not 24\/7|Offline|Geo-restricted)\]/ig)||[]).join(' ');
    return {id,name,tvg,group:genres[0],genres,source:'IPTV-org',directory:true,url,code,country,quality,note,
      terms:[raw,tvg,...genres,country,code,quality,'iptv-org'].join(' ').toLowerCase()}
  })
}
const numberFmt=new Intl.NumberFormat('en-US');
const fmt=n=>numberFmt.format(n);
let catalogue=directoryEntries(embeddedRows),countryFilter='',lastRefresh=0,refreshing=false,dirStatus='',sortMode='default';
const defaultRegion={dw:'DE',france:'FR',aje:'QA',nasa:'US',sport:'CH'};
for(const c of stations){
  c.code=defaultRegion[c.id]||'MY';c.country=countryName(c.code);
  c.genres=[c.group]
}
function prepareDirectory(){
  const byURL=new Map(stations.filter(c=>c.url).map(c=>[c.url,c]));
  for(const c of stations){c.genres=[c.group];c.alsoDirectory=false}
  const extras=[];
  for(const c of catalogue){
    const fixed=byURL.get(c.url);
    if(fixed){fixed.genres=[...new Set([...fixed.genres,...c.genres])];fixed.alsoDirectory=true}
    else extras.push(c)
  }
  return extras
}
// Cache only the last validated public list. On devices without IndexedDB the embedded list remains available.
function cacheDir(value){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('pulse-directory-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('snapshots');
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(new Error('Directory storage blocked'));
  req.onsuccess=()=>{
   const db=req.result;
   try{
    const tx=db.transaction('snapshots',value?'readwrite':'readonly'),store=tx.objectStore('snapshots');
    const op=value?store.put(value,'directory'):store.get('directory');
    tx.oncomplete=()=>{db.close();resolve(op.result)};
    tx.onabort=()=>{db.close();reject(tx.error)}
   }catch(error){db.close();reject(error)}
  }
 })
}
async function restoreDirectory(){
 if(typeof indexedDB==='undefined')return;
 try{
  const snap=await cacheDir();
  if(!snap||refreshing||lastRefresh||!Array.isArray(snap.rows)||!snap.rows.length)return;
  const valid=snap.rows.every(r=>Array.isArray(r)&&Array.isArray(r[2])&&typeof r[1]==='string'&&safeUrl(r[3])===r[3]);
  if(!valid)return;
  newLinks=new Set(snap.added||[]);catalogue=directoryEntries(snap.rows);lastRefresh=snap.time;rebuild();
  if(tab==='Live TV'&&!modal.open){results();updateStatus()}else if(tab==='Home'&&!playing)home()
 }catch{}
}
async function refreshDirectory(){
 if(refreshing)return;
 refreshing=true;dirStatus='Updating channels…';updateStatus();
 try{
  let rows;
  for(const url of [directoryUrl,directoryMirror]){
   try{
    const data=await fetchText(url);
    if(!data.trimStart().startsWith('#EXTM3U'))continue;
    const fresh=directoryRows(data);
    if(fresh.length<Math.max(100,embeddedRows.length*.5)||new Set(fresh.flatMap(r=>r[2])).size<10)continue;
    rows=fresh;break;
   }catch{}
  }
  if(!rows)throw Error();
  markUpdates(catalogue,rows);catalogue=directoryEntries(rows);lastRefresh=Date.now();rebuild();
  dirStatus='Updated '+fmt(rows.length)+' streams · '+fmt(newLinks.size)+' new';
  try{await cacheDir({time:lastRefresh,rows,added:[...newLinks]})}catch{dirStatus+=' · This session only'}
  if(tab==='Live TV')library();else if(tab==='Home'&&!playing)home()
 }catch{dirStatus='Update failed. Your existing channels are still available.'}
 finally{refreshing=false;updateStatus();toast(dirStatus)}
}
function updateStatus(){
 const label=$('#directory-status');
 if(label)label.textContent=dirStatus||(lastRefresh?'Updated '+day(lastRefresh)+' · '+tm(lastRefresh)+' MYT':'Built-in catalogue · '+fmt(catalogue.length)+' IPTV-org streams');
 const btn=$('[data-a="refreshDir"]');if(btn)btn.disabled=refreshing;
}
