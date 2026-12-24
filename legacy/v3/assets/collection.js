'use strict';
// The broadcast index, storefront links and the on-device library have independent IDs.
// No network or media requests are made to populate these indexes.
const continents={
 'Asia':'AE AF BD CN GE HK ID IL IN IQ IR JO JP KH KP KR LB LK MN MO MY NP PH PK PS QA SA SG TH TR TW VN YE',
 'Europe':'AL AT BE BG CH CZ DE DK EE ES FI FR GB GR HR HU IE IM IS IT LT LV MD NL NO PL PT RO RS RU SE SK UA VA',
 'Africa':'AO BJ CD CI CM DZ ER ET GH KE LR MA MU MW MZ NA NG SC SO TN TZ UG ZA ZM ZW',
 'North America':'BB CA CR DO GT HN HT JM KY MX NI US VC',
 'South America':'AR BO BR CL CO EC PE PY UY VE',
 'Oceania':'AU FJ GU NZ TO WF'
};
const regionIndex=new Map(Object.entries(continents).flatMap(([region,list])=>list.split(' ').map(code=>[code,region])));
const extras=new Map(),tunes=[],storefront=[],files=[];
const isAudio=c=>c?.group==='Radio'||c?.media==='Music';
const movieTab=t=>t==='Movies'||t==='TV Shows';
const tabArt=t=>({'TV Shows':'shows',Movies:'movies',Radio:'radio',Music:'music'}[t]||'movies');
const lens=(text,q)=>q.toLowerCase().trim().split(/\s+/).every(part=>text.toLowerCase().includes(part));
const trimExt=n=>n.replace(/\.[a-z\d]{2,6}$/i,'');
let collections=[],watchlist=[],positions={},mediaOrder=[],hiddenShelves=[],storageReady;
let fm,cinema,music,selectionAudio=[],selectionScreen=[],objectUrl='';
const shelfNames={quick:'Quick tune',recent:'Recently opened',radio:'Radio',movies:'Movies',shows:'TV Shows',local:'Malaysia',genres:'Browse by category',global:'World TV',other:'Explore more'};
function initMedia(){
 for(const [name,code,state,lang,format,url,codec,bitrate] of radioIndex){
  const c={id:'fm'+keyFor(url),name,code,country:countryName(code),state,lang,format,url,codec,bitrate,group:'Radio',source:'Radio Browser'};
  tunes.push(c);extras.set(c.id,c)
 }
 for(const c of stations.filter(c=>c.group==='Radio')){
  c.state='Kuala Lumpur';c.format='RTM';tunes.push(c)
 }
 for(const [group,rows] of Object.entries(storeIndex)){
  for(const [name,year,genre,creator,page,picture] of rows){
   const c={id:'st'+keyFor(page),group,name,year,genre,creator,page,picture,source:'Apple TV'};
   storefront.push(c);extras.set(c.id,c)
  }
 }
 for(const k of ['Shuffle','Repeat','More','Up','Down','Pin'])icons[k]=({
  Shuffle:'<path d="M3 5h2c5 0 9 14 14 14h2m-4-4 4 4-4 4M3 19h2c2 0 4-3 5-4M14 9c2-3 3-4 5-4h2m-4-4 4 4-4 4"/>',
  Repeat:'<path d="m16 2 3 3-3 3M4 12V9a4 4 0 0 1 4-4h11m-11 17-3-3 3-3m12-4v3a4 4 0 0 1-4 4H5"/>',
  More:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  Up:'<path d="m6 15 6-6 6 6"/>',Down:'<path d="m6 9 6 6 6-6"/>',
  Pin:'<path d="M6 3h12v18l-6-4-6 4Z"/>'
 })[k];
 collections=get('collections',[]);watchlist=get('watchlist',[]);positions=get('positions',{});
 mediaOrder=[...new Set([...get('shelves',[]),...Object.keys(shelfNames)])].filter(k=>Object.hasOwn(shelfNames,k));
 hiddenShelves=get('hiddenShelves',[]);
 fm={region:'',code:'',area:'',q:'',type:'All',sort:'Recommended',limit:48,...get('radioPlace',{})};
 cinema={q:'',kind:'Explore',genre:'All',limit:36};
 music={q:'',view:'Tracks',sort:'Added',limit:60};
}
const radioList=()=>[...tunes,...custom.filter(c=>c.group==='Radio')];
function radioSelection(){
 const list=radioList().filter(c=>
  (!fm.region||regionIndex.get(c.code)===fm.region)&&(!fm.code||fm.code===c.code)&&(!fm.area||fm.area===c.state)&&
  (fm.type==='All'||(fm.type==='Saved'?isFav(c.id):fm.type==='Imported'?c.custom:fm.type===c.format))&&
  lens([c.name,c.country,c.code,regionIndex.get(c.code),c.state,c.lang,c.format,c.source].join(' '),fm.q));
 const rank=c=>c.code==='MY'?0:c.code==='SG'?1:regionIndex.get(c.code)==='Asia'?2:3;
 return list.sort((a,b)=>fm.sort==='A–Z'?a.name.localeCompare(b.name):fm.sort==='Country'?(a.country||'').localeCompare(b.country||''):
  Number(isFav(b.id))-Number(isFav(a.id))||rank(a)-rank(b))
}
function selectPlace(kind,value){
 if(kind==='region'){fm.region=value;fm.code='';fm.area=''}
 if(kind==='code'){fm.code=value;fm.area=''}
 if(kind==='area')fm.area=value;
 if(kind==='reset'){Object.assign(fm,{region:'',code:'',area:'',q:'',type:'All',sort:'Recommended'})}
 if(kind==='local')Object.assign(fm,{region:'Asia',code:'MY',area:'',type:'All',q:''});
 fm.limit=48;
 set('radioPlace',{region:fm.region,code:fm.code,area:fm.area});
 closeDialog();radioPage()
}
function places(mode){
 const d={region:'region',code:'country',area:'state or city'}[mode];
 const all=radioList().filter(c=>c.code&&(mode==='region'||!fm.region||regionIndex.get(c.code)===fm.region)&&(mode!=='area'||c.code===fm.code));
 const opts=new Map();
 for(const c of all){
  const id=mode==='region'?regionIndex.get(c.code):mode==='code'?c.code:c.state;
  if(id)opts.set(id,(opts.get(id)||0)+1)
 }
 const name=k=>mode==='code'?countryName(k):k;
 show('Choose '+d,`<label class="find">${ic('Search')}<input id="placeSearch" placeholder="Search" aria-label="Search locations"></label><div id="placeList"></div>`);
 function paint(q=''){
  const row=(v,label,count)=>button('place',mode+'|'+v,`<span class="grow cut">${e(label)}</span><small>${fmt(count)}</small>${v===fm[mode]?ic('Check'):''}`,'optionRow '+(v===fm[mode]?'accent':''));
  const items=[...opts.keys()].filter(k=>lens(name(k)+' '+k,q)).sort((a,b)=>Number(b==='MY')-Number(a==='MY')||name(a).localeCompare(name(b)));
  $('#placeList').innerHTML=row('',mode==='code'?'All countries':mode==='region'?'All regions':'All areas',all.length)+items.map(k=>row(k,name(k),opts.get(k))).join('')+(!items.length?'<p>No matching places.</p>':'')
 }
 $('#placeSearch').oninput=evt=>paint(evt.target.value);paint()
}
function mediaSearch(id,label,value){
 return `<label class="find mediaFind">${ic('Search')}<input id="${id}" type="search" placeholder="${e(label)}" aria-label="${e(label)}" value="${e(value)}" autocomplete="off"></label>`
}
function feature(t,label,heading,desc,actions){
 return `<section class="spot img-${tabArt(t)}"><div><div class="overline">${ic(t==='Radio'?'Radio':t==='Music'?'AudioLines':t==='Movies'?'Clapperboard':'Tv')}${e(label)}</div><h1>${e(heading)}</h1><p>${e(desc)}</p><div class="row wrap">${actions}</div></div></section>`
}
const placeName=c=>[c.state,c.country].filter(Boolean).join(' · ')||c.source;
function sleeve(c,large=false){
 const audio=c.media==='Music',hue=parseInt(keyFor(c.id).slice(-4),36)%360;
 const letters=audio?'':(c.code||'FM');
 return `<span class="sleeve${large?' vinyl':''}" style="--h:${hue}" aria-hidden="true">${ic(audio?'Music':'Radio')}${letters?'<b>'+e(letters)+'</b>':''}</span>`
}
function tuneRow(c,actions=true,action="tune"){
 const radio=c.group==='Radio',now=playing?.id===c.id;
 const sub=radio?[placeName(c),c.format].filter(Boolean).join(' · '):c.artist;
 const inside=sleeve(c)+`<span class="grow"><b class="cut">${e(c.name)}</b><small class="cut">${e(sub)}</small></span>${ic(now?'AudioLines':'Play',now?'accent':'playGlyph filled')}`;
 return `<div class="tuneRow${now?' tuned':''}">${button(action,c.id,inside,'tuneButton','Play '+c.name+' · '+sub)}${actions?heart(c.id)+(radio?'':ib('trackMenu',c.id,'More','Options for '+c.name)):''}</div>`
}
function radioPage(){
 const codes=new Set(tunes.map(c=>c.code)),selectedPlace=fm.area||(fm.code?countryName(fm.code):fm.region);
 const areas=fm.code&&tunes.some(c=>c.code===fm.code&&c.state);
 const filterBtn=(m,n,title)=>button('places',m,ic(n)+'<span class="cut">'+e(title)+'</span>'+ic('ChevronDown'),'filterBtn '+(fm[m]?'highlight':''));
 const hero=feature('Radio','Live radio',selectedPlace||'World radio',selectedPlace?[fm.region,fm.code?countryName(fm.code):'',fm.area].filter(Boolean).join(' · '):fmt(tunes.length)+' stations · '+codes.size+' countries',
  button('localRadio','',ic('Radio')+'Malaysia','btn primary miniBtn')+button('places','code',ic('Earth')+'Countries','btn filmBtn miniBtn'));
 const topics=['All','Saved','News','Talk','Sports','Weather','Information','RTM',...(custom.some(c=>c.group==='Radio')?['Imported']:[])];
 main.innerHTML=hero+`<section class="mediaBody">${mediaSearch('fmSearch','Station, language or city',fm.q)}
 <div class="placeBar">${filterBtn('region','Earth',fm.region||'Regions')}${filterBtn('code','Globe',fm.code?countryName(fm.code):'Countries')}${areas?filterBtn('area','Compass',fm.area||'Local area'):''}${button('clearRadio','','Reset','link')}</div>
 ${chips(topics,fm.type,'fmType')}<div id="fmResults"></div></section>`;
 $('#fmSearch').oninput=ev=>{fm.q=ev.target.value;fm.limit=48;radioResults()};radioResults()
}
function radioResults(){
 const matches=selectionAudio=radioSelection(),list=matches.slice(0,fm.limit);
 $('#fmResults').innerHTML=`<div class="railhead mediaHead"><h2>${fmt(matches.length)} ${matches.length===1?'station':'stations'}</h2>${button('fmSort','',ic('AlignLeft')+fm.sort,'link')}</div>`+
 (list.length?`<div class="tuneGrid">${list.map(c=>tuneRow(c)).join('')}</div>${matches.length>fm.limit?button('moreRadio','','More stations','btn more'):''}`:
 empty('Radio','No stations here','Try another place or topic. Save a station with its heart.',button('clearRadio','','Reset filters','btn')))+
 '<div class="footnote">Station directory from Radio Browser and RTM. Live programmes and availability vary.</div>'
}
// Curated storefront titles are links. Live channels and personal videos have their own playback paths.
function artwork(c){
 if(!prefs.posterArt)return '';
 return '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+e(c.picture)+'" alt="">'
}
document.addEventListener('error',ev=>{if(ev.target?.matches?.('.poster img'))ev.target.remove()},true);
function storeCard(c){
 const marked=watchlist.includes(c.id);
 return button('titleInfo',c.id,`<span class="poster img-${tabArt(c.group)}">${artwork(c)}${marked?'<span class="ribbon">'+ic('Pin','filled')+'</span>':''}</span><b class="cut">${e(c.name)}</b><small class="cut">${e(c.year+' · '+c.genre)}</small>`,'posterTile '+(c.group==='Movies'?'tall':'series'),c.name+' · '+c.year)
}
function showTitle(id){
 const c=extras.get(id);if(!c?.picture)return;
 const saved=watchlist.includes(id),movie=c.group==='Movies';
 show(c.name,`<div class="titleSheet"><div class="poster img-${tabArt(c.group)}">${artwork(c)}</div><div><div class="overline accent">${movie?'Movie':'TV show'}</div><h3>${e(c.genre)}</h3><p>${e(c.year)} · ${e(c.creator)}</p><small>Apple TV · ${movie?'Malaysia':'United States'} storefront</small></div></div><div class="stack">
 ${launch(c.page,ic('ExternalLink')+'View on Apple TV','btn primary','View on Apple TV')}
 ${button('bookmark',id,ic(saved?'CircleCheck':'Pin')+(saved?'Remove from watchlist':'Add to watchlist'),'btn')}
 <small>Opens the provider’s listing. Region, account and payment requirements apply. For in-app playback, choose Live channels or add your own files.</small></div>`)
}
function screenSet(t){return channels.filter(c=>c.url&&(c.genres||[c.group]).includes(t==='Movies'?'Movies':'Series')&&visibleChannel(c))}
function libraryFiles(t){
 return [...files.filter(f=>f.media===t),...custom.filter(c=>t!=='Music'&&/\.mp4(?:[?#]|$)/i.test(c.url)&&(t==='Movies'?/^movies?$/i:/^(series|tv shows?)$/i).test(c.group))]
}
const isVod=c=>c?.media&&c.media!=='Music'||c?.custom&&/^(movies?|series|tv shows?)$/i.test(c.group)&&/\.mp4(?:[?#]|$)/i.test(c.url);
function clockText(s){
 if(!Number.isFinite(s)||s<0)return '0:00';
 s=Math.floor(s);return (s>=3600?Math.floor(s/3600)+':':'')+String(Math.floor(s/60)%60).padStart(s>=3600?2:1,'0')+':'+String(s%60).padStart(2,'0')
}
const chooseFiles=t=>button('pickFiles',t,ic('Plus')+(t==='Music'?'Add music':'Add videos'),'btn primary miniBtn');
function videoRow(c){
 const saved=positions[c.id];
 return `<div class="item movieRow">${button('play',c.id,ic('CirclePlay','accent')+'<span class="grow"><b class="cut">'+e(c.name)+'</b><small class="cut">'+(saved?'Resume at '+clockText(saved.current):e(c.source))+'</small>'+(saved?'<span class="progress"><i style="width:'+Math.round(100*saved.current/saved.duration)+'%"></i></span>':'')+'</span>','watch','Play '+c.name)}${heart(c.id)}${c.media?ib('removeFile',c.id,'Trash2','Remove '+c.name):''}</div>`
}
function cinemaPage(){
 const t=tab,group=t==='Movies'?'film':'series';
 const tabs=chips(['Explore','Live channels','My videos','Watchlist'],cinema.kind,'screenType');
 const nav=chips(['Movies','TV Shows'],t,'nav');
 main.innerHTML=feature(t,group==='film'?'Cinema':'Series',t,'Browse titles, tune in live or play your own videos.',
  button('screenType','Live channels',ic('Play','filled')+'Live channels','btn primary miniBtn')+button('pickFiles',t,ic('Plus')+'Add videos','btn filmBtn miniBtn'))+
  `<section class="mediaBody"><div class="screenTabs">${nav}</div>${tabs}${mediaSearch('screenSearch','Search '+t.toLowerCase()+', genres or channels',cinema.q)}<div id="screenBody"></div></section>`;
 $('#screenSearch').oninput=ev=>{cinema.q=ev.target.value;cinema.limit=36;cinemaResults()};cinemaResults()
}
function cinemaResults(){
 const t=tab,showing=cinema.kind,all=storefront.filter(c=>c.group===t);
 let out='';
 const match=c=>lens([c.name,c.creator,c.genre,c.country,c.year,current(c)?.title].join(' '),cinema.q);
 const list=selectionScreen=screenSet(t).filter(match).sort((a,b)=>Number(verified(b))-Number(verified(a))||Number(!!a.note)-Number(!!b.note)||Number(b.code==='MY')-Number(a.code==='MY'));
 const videos=libraryFiles(t).filter(match).sort((a,b)=>(positions[b.id]?.at||0)-(positions[a.id]?.at||0)||a.name.localeCompare(b.name,undefined,{numeric:true}));
 const emptyScreen=()=>empty('Search','No matching titles','Try another search or category.',button('screenReset','','Clear filters','btn'));
 const head=(name,side='')=>`<div class="railhead mediaHead"><h2>${name}</h2>${side}</div>`;
 if(showing==='My videos'||(showing==='Explore'&&videos.length)){
  out+=head(showing==='Explore'?'Your videos':'My videos',chooseFiles(t));
  if(!videos.length)out+=cinema.q?emptyScreen():empty('FolderOpen','Start your library','Choose videos from this device. Pulse saves your position when history is on.',button('pickFiles',t,'Choose videos','btn'));
  else out+='<div class="grid">'+videos.slice(0,showing==='Explore'?4:cinema.limit).map(videoRow).join('')+'</div>'+(showing==='My videos'&&videos.length>cinema.limit?button('screenMore','','Show more','btn more'):'')
 }
 if(showing==='Live channels'||(showing==='Explore'&&list.length)){
  out+=head('Live channels',showing==='Explore'?button('screenType','Live channels','View all '+fmt(list.length),'link'):button('world',t==='Movies'?'Movies':'Series','Check channels','link'));
  if(!list.length)out+=prefs.availableOnly?empty('Tv','No recent playback','Check channels on Live TV or turn off Available only.',button('settings','','Settings','btn')):emptyScreen();
  else out+=showing==='Explore'?'<div class="rail">'+list.slice(0,12).map(station).join('')+'</div>':'<div class="grid">'+list.slice(0,cinema.limit).map(c=>channelRow(c)).join('')+'</div>'+(list.length>cinema.limit?button('screenMore','','More channels','btn more'):'')
 }
 if(['Explore','Watchlist'].includes(showing)){
  const saved=showing==='Watchlist',source=saved?watchlist.map(byId).filter(c=>c?.group===t):all;
  const found=source.filter(c=>match(c)&&(cinema.genre==='All'||cinema.genre===c.genre));
  out+=head(saved?'Watchlist':'On Apple TV',`<small>${t==='Movies'?'Malaysia':'US'} · ${found.length} titles</small>`);
  if(source.length)out+=chips(['All',...new Set(source.map(c=>c.genre))],cinema.genre,'genreTitle');
  out+=found.length?`<div class="coverGrid ${t==='Movies'?'movieGrid':'seriesGrid'}">${found.slice(0,cinema.limit).map(storeCard).join('')}</div>${found.length>cinema.limit?button('screenMore','','More titles','btn more'):''}`:
   (saved&&!source.length?empty('Pin','Your watchlist','Open a title and save it here.',button('screenType','Explore','Explore titles','btn')):emptyScreen())
 }
 $('#screenBody').innerHTML=out
}

// Only files explicitly chosen in the picker enter the personal library.
function fileStore(op,record){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('pulse-personal',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('media',{keyPath:'id'});
  req.onerror=req.onblocked=()=>reject(Error('Storage unavailable'));
  req.onsuccess=()=>{
   const db=req.result;
   try{
    const tx=db.transaction('media',op==='getAll'?'readonly':'readwrite');
    const store=tx.objectStore('media'),action=op==='getAll'?store.getAll():store[op](record);
    tx.oncomplete=()=>{db.close();resolve(action.result)};
    tx.onabort=()=>{db.close();reject(tx.error)}
   }catch(err){db.close();reject(err)}
  }
 })
}
function attachFile(c){
 if(extras.has(c.id))return;
 extras.set(c.id,c);files.unshift(c)
}
async function loadPersonal(){
 try{
  const list=await fileStore('getAll');
  for(const c of list.sort((a,b)=>a.added-b.added)){
   if(c.id?.startsWith('local-')&&c.file instanceof Blob&&(movieTab(c.media)||c.media==='Music'))attachFile(c)
  }
  if(list.length&&!playing&&!modal.open)redrawMedia()
 }catch{}
}
function pickFiles(t){
 const field=$('#picker');field.value='';field.accept=t==='Music'?'audio/*':'video/*';
 field.onchange=()=>importMedia(Array.from(field.files||[]),t);field.click()
}
function fileInfo(file,t){
 const music=t==='Music',base=trimExt(file.name).slice(0,150);
 if(!file.size||!(music?file.type.startsWith('audio/')||/\.(mp3|m4a|aac|wav|flac|oga|opus|ogg)$/i.test(file.name):
  file.type.startsWith('video/')||/\.(mp4|m4v|webm|mov|mkv)$/i.test(file.name)))return;
 let name=base,artist='On this device';
 if(music&&base.includes(' - ')){const parts=base.split(' - ');artist=parts.shift();name=parts.join(' - ')}
 const id='local-'+keyFor([t,file.name,file.size,file.lastModified].join('|'));
 return {id,file,media:t,name:name||base,artist,added:Date.now(),group:t,source:'On this device'}
}
let importing=false;
async function importMedia(incoming,t){
 if(!incoming.length)return;
 if(importing){toast('Still adding files. Try again shortly.');return}
 importing=true;let count=0,temporary=0;
 try{
  toast('Adding to '+t+'…');await storageReady;
  for(const file of incoming){
   const c=fileInfo(file,t);
   if(!c||extras.has(c.id))continue;
   try{await fileStore('put',c)}catch{c.session=true;temporary++}
   attachFile(c);count++
  }
  $('#picker').value='';
  if(count&&tab===t){
   if(movieTab(t))Object.assign(cinema,{kind:'My videos',q:'',limit:36});
   else Object.assign(music,{view:'Tracks',q:'',limit:60});
   redrawMedia()
  }
  toast(count?count+' added'+(temporary?' · '+temporary+' this session only':' on this device'):'No new supported files selected')
 }finally{importing=false}
}
async function forgetFile(id){
 const c=extras.get(id);if(!c?.media)return;
 if(!c.session)try{await fileStore('delete',id)}catch{toast('Could not remove the saved copy');return}
 if(playing===c)stop();
 files.splice(files.indexOf(c),1);extras.delete(id);delete positions[id];set('positions',positions);
 recent=recent.filter(i=>i!==id);fav=fav.filter(i=>i!==id);queue=queue.filter(i=>i!==id);
 for(const p of collections)p.ids=p.ids.filter(i=>i!==id);
 set('recent',recent);set('fav',fav);set('collections',collections);closeDialog();redrawMedia()
}
function savePosition(c,v,ended=false){
 if(!prefs.history||!isVod(c)||!Number.isFinite(v?.duration)||v.duration<=0||!Number.isFinite(v.currentTime))return;
 if(ended||v.currentTime>=v.duration-1||v.currentTime<1)delete positions[c.id];
 else positions[c.id]={current:v.currentTime,duration:v.duration,at:Date.now()};
 set('positions',positions)
}
function currentCollection(){return collections.find(p=>p.id===music.view)}
function musicList(){
 const p=currentCollection();
 const list=(p?fromIds(p.ids):libraryFiles('Music')).filter(c=>c.media==='Music'&&(music.view!=='Liked'||isFav(c.id))&&lens(c.name+' '+c.artist,music.q));
 if(!p&&music.sort!=='Added')list.sort((a,b)=>music.sort==='Artist'?a.artist.localeCompare(b.artist)||a.name.localeCompare(b.name):a.name.localeCompare(b.name));
 return list
}
function musicPage(){
 const n=libraryFiles('Music').length;
 const views=[['Tracks','Tracks'],['Liked','Liked'],...collections.map(p=>[p.id,p.name])];
 main.innerHTML=feature('Music','Your library','Music',n?fmt(n)+' tracks · '+collections.length+' playlists':'Play files from your device and build playlists.',chooseFiles('Music')+button('newMix','',ic('ListPlus')+'New playlist','btn filmBtn miniBtn'))+
 `<section class="mediaBody"><div class="chips musicViews">${views.map(([id,name])=>button('musicView',id,e(name),'chip '+(id===music.view?'selected':''))).join('')}</div>${mediaSearch('musicSearch','Search tracks or artists',music.q)}<div id="musicBody"></div></section>`;
 $('#musicSearch').oninput=ev=>{music.q=ev.target.value;music.limit=60;musicResults()};musicResults()
}
function musicResults(){
 const list=selectionAudio=musicList(),p=currentCollection();
 const actions=(list.length?ib('playMix','','CirclePlay','Play selection')+ib('shuffleMix','','Shuffle','Shuffle selection'):'')+
 (p?ib('manageMix',p.id,'More','Edit playlist'):button('musicSort','',ic('AlignLeft')+music.sort,'link'));
 $('#musicBody').innerHTML=`<div class="railhead mediaHead"><h2 class="cut">${e(p?.name||music.view)}</h2><div class="row controls">${actions}</div></div>`+
 (list.length?`<div class="tuneGrid">${list.slice(0,music.limit).map(c=>tuneRow(c)).join('')}</div>${list.length>music.limit?button('musicMore','','More tracks','btn more'):''}`:
  music.q?empty('Search','No matches','Choose a different track or artist.',button('musicView',music.view,'Reset search','btn')):
  p||music.view==='Liked'?empty('Music','No tracks here yet',p?'Open track options to add music to this playlist.':'Tap the heart next to a track to save it here.',button('musicView','Tracks','Browse tracks','btn')):
  empty('FolderOpen','Add your first track','Choose one or more audio files. Pulse keeps a local copy when storage allows.',button('pickFiles','Music',ic('FileUp')+'Choose audio','btn')))+
  '<div class="footnote">Personal files stay on this device. Use Artist - Title filenames to group tracks by artist.</div>'
}
function mixDialog(track='',id=''){
 const p=collections.find(x=>x.id===id);
 show(p?'Edit playlist':'New playlist',`<div class="stack"><label class="field">Playlist name<input type="text" id="mixName" maxlength="48" value="${e(p?.name||'')}" placeholder="Road trip"></label>${button('saveMix',id+'|'+track,p?'Save':'Create playlist','btn primary')}${p?button('deleteMix',id,'Delete playlist','btn danger'):''}</div>`);
 $('#mixName').oninput=ev=>ev.target.setCustomValidity('');$('#mixName').focus()
}
function trackMenu(id){
 const c=byId(id),p=currentCollection();if(!c)return;
 const members=collections.map(col=>button('member',col.id+'|'+id,ic(col.ids.includes(id)?'CircleCheck':'CirclePlus')+'<span class="grow cut">'+e(col.name)+'</span>','pref '+(col.ids.includes(id)?'accent':''))).join('');
 show(c.name,`<div class="stack">${p?'<div class="row">'+button('moveTrack','-1|'+id,ic('Up')+'Move up','btn miniBtn')+button('moveTrack','1|'+id,ic('Down')+'Move down','btn miniBtn')+'</div>':''}
 <h3>Playlists</h3><div>${members}${pref('newMix',id,'Plus','New playlist','Include this track')}</div>
 ${button('removeFile',id,'Remove from library','btn danger')}</div>`)
}
function mixSave(){set('collections',collections);closeDialog();musicPage()}
function moveIn(list,id,step){
 const i=list.indexOf(id),j=i+step;
 if(i<0||j<0||j>=list.length)return;
 [list[i],list[j]]=[list[j],list[i]]
}
function redrawMedia(){
 if(tab==='Radio')radioPage();else if(movieTab(tab))cinemaPage();else if(tab==='Music')musicPage();
 else if(tab==='Home')home();else if(tab==='My list')myList()
}
function shuffleRows(items){
 const copy=items.slice();
 for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}
 return copy
}
function startAudio(id,shuffle=false){
 if(!['Radio','Music'].includes(tab)||!selectionAudio.some(c=>c.id===id))return play(byId(id));
 queue=(shuffle?shuffleRows(selectionAudio):selectionAudio).map(c=>c.id);play(byId(shuffle?queue[0]:id),true)
}
function libraryQueue(c){
 if(tab==='My list'&&['History','Favourites'].includes(selectedList))return fromIds(selectedList==='History'?recent:fav);
 if(c.media==='Music')return libraryFiles('Music');
 if(c.group==='Radio')return radioList();
 if(isVod(c))return libraryFiles(c.media||(/^movies?$/i.test(c.group)?'Movies':'TV Shows'));
 if(movieTab(tab)&&selectionScreen.includes(c))return selectionScreen;
 return null
}
function homeEdit(){
 const y=modal.open?modal.scrollTop:0;
 const row=(k,i)=>`<div class="orderRow"><b class="grow">${e(shelfNames[k])}</b>${ib('hideShelf',k,hiddenShelves.includes(k)?'EyeOff':'Eye',(hiddenShelves.includes(k)?'Show ':'Hide ')+shelfNames[k],hiddenShelves.includes(k)?'dim':'accent')}${i?ib('moveShelf','-1|'+k,'Up','Move '+shelfNames[k]+' up'):'<span class="icon"></span>'}${i<mediaOrder.length-1?ib('moveShelf','1|'+k,'Down','Move '+shelfNames[k]+' down'):'<span class="icon"></span>'}</div>`;
 show('Organise Home',mediaOrder.map(row).join('')+'<div class="row spread arrangeEnd">'+button('defaultShelves','','Reset layout','link')+button('close','','Done','btn primary miniBtn')+'</div>');modal.scrollTop=y
}
function persistHome(){
 set('shelves',mediaOrder);set('hiddenShelves',hiddenShelves);if(tab==='Home')home();homeEdit()
}
function homeScreenRail(t){
 const items=storefront.filter(c=>c.group===t).slice(0,12);
 return `<section class="section"><div class="railhead"><h2>${t}</h2>${button('nav',t,'View all','link')}</div><div class="rail coverRail ${t==='Movies'?'movieGrid':'seriesGrid'}">${items.map(storeCard).join('')}</div></section>`
}
function homeTunes(){
 const saved=fromIds(fav).filter(c=>c.group==='Radio');
 const list=(saved.length?saved:tunes.filter(c=>c.code==='MY'||c.code==='SG')).slice(0,6);
 return `<section class="section"><div class="railhead"><h2>${saved.length?'Saved radio':'Radio nearby'}</h2>${button('nav','Radio','World radio','link')}</div><div class="tuneGrid">${list.map(c=>tuneRow(c,false)).join('')}</div></section>`
}
function sectionNav(){
 return `<div class="jumpGrid">${[['Movies','Clapperboard'],['TV Shows','Tv'],['Radio','Radio'],['Music','Music']].map(([t,n])=>button('nav',t,ic(n)+'<b>'+t+'</b>','jump img-'+tabArt(t))).join('')}</div>`
}
function homeSections(){
 const checked=channels.filter(c=>!isAudio(c)&&verified(c));
 const parts={
  quick:()=>rail('Quick tune',quick(),'filter',prefs.availableOnly?'All':'Picks',prefs.availableOnly?'All playable':'View picks'),
  recent:()=>rail('Recently opened',fromIds(recent).filter(c=>!isAudio(c)&&!c.media),'recent','','History'),
  radio:homeTunes,movies:()=>homeScreenRail('Movies'),shows:()=>homeScreenRail('TV Shows'),
  local:()=>rail('Malaysia',channels.filter(c=>c.code==='MY'&&c.group!=='Radio'),'filter','Malaysia','Local channels'),
  genres:()=>`<section class="section"><div class="railhead"><h2>Browse by category</h2>${button('categories','','All categories','link')}</div><div class="genres">${groups.map(([name,pic])=>button('filter',name,art(pic)+'<span>'+name+'</span>','category')).join('')}</div></section>`,
  global:browseDirectory,other:()=>prefs.availableOnly?'':rail('Explore more',channels.filter(c=>c.url&&c.group!=='Radio'&&!c.note&&!pickFor(c)),'filter','In-app')
 };
 const status=prefs.availableOnly?(checked.length?`<div class="section row spread panelStatus">${ic('CircleCheck')}<span class="grow">Available only</span>${button('allAgain','','Show all','link')}</div>`:''):rail('Played on this device',checked,'only','','Available only');
 return sectionNav()+status+mediaOrder.filter(k=>!hiddenShelves.includes(k)).map(k=>parts[k]()).join('')
}
function mediaAction(a,v=''){
 const [key,...tail]=v.split('|'),id=tail.join('|');
 switch(a){
 case 'places':places(v);break;
 case 'place':selectPlace(key,id);break;
 case 'clearRadio':selectPlace('reset');break;
 case 'localRadio':selectPlace('local');break;
 case 'fmType':fm.type=v;fm.limit=48;radioPage();break;
 case 'fmSort':fm.sort=fm.sort==='Recommended'?'A–Z':fm.sort==='A–Z'?'Country':'Recommended';radioResults();break;
 case 'moreRadio':fm.limit+=48;radioResults();break;
 case 'tune':startAudio(v);break;
 case 'screenType':Object.assign(cinema,{kind:v,q:'',genre:'All',limit:36});cinemaPage();break;
 case 'genreTitle':cinema.genre=v;cinema.limit=36;cinemaResults();break;
 case 'screenReset':Object.assign(cinema,{q:'',genre:'All',limit:36});cinemaPage();break;
 case 'screenMore':cinema.limit+=36;cinemaResults();break;
 case 'titleInfo':showTitle(v);break;
 case 'bookmark':
  watchlist=watchlist.includes(v)?watchlist.filter(x=>x!==v):[v,...watchlist];
  set('watchlist',watchlist);redrawMedia();showTitle(v);break;
 case 'pickFiles':pickFiles(v);break;
 case 'removeFile':show('Remove file?',`<div class="stack"><p>Remove ${e(byId(v).name)} from Pulse and its playlists? Your original file stays on your device.</p>${button('forgetFile',v,'Remove copy','btn danger')}${button('close','','Cancel','btn')}</div>`);break;
 case 'forgetFile':forgetFile(v);break;
 case 'musicView':Object.assign(music,{view:v,q:'',limit:60});musicPage();break;
 case 'musicMore':music.limit+=60;musicResults();break;
 case 'musicSort':music.sort=music.sort==='Added'?'Artist':music.sort==='Artist'?'A–Z':'Added';musicResults();break;
 case 'playMix':case 'shuffleMix':if(selectionAudio.length)startAudio(selectionAudio[0].id,a==='shuffleMix');break;
 case 'newMix':mixDialog(v);break;
 case 'manageMix':mixDialog('',v);break;
 case 'saveMix':{
  const name=$('#mixName').value.trim().slice(0,48);
  if(!name||collections.some(c=>c.id!==key&&c.name.toLowerCase()===name.toLowerCase())){$('#mixName').setCustomValidity('Choose a new playlist name.');$('#mixName').reportValidity();return}
  if(key)collections.find(p=>p.id===key).name=name;
  else{
   const pid='mix'+Date.now();collections.push({id:pid,name,ids:id?[id]:[]});
   if(!id)Object.assign(music,{view:pid,q:''})
  }
  mixSave();toast('Playlist saved');break
 }
 case 'deleteMix':show('Delete playlist?','<div class="stack"><p>The tracks stay in your library.</p>'+button('confirmMix',v,'Delete playlist','btn danger')+button('close','','Cancel','btn')+'</div>');break;
 case 'confirmMix':collections=collections.filter(p=>p.id!==v);music.view='Tracks';mixSave();break;
 case 'member':{
  const p=collections.find(x=>x.id===key);p.ids=p.ids.includes(id)?p.ids.filter(x=>x!==id):[...p.ids,id];
  mixSave();toast('Playlist updated');break
 }
 case 'trackMenu':trackMenu(v);break;
 case 'moveTrack':moveIn(currentCollection().ids,id,+key);mixSave();break;
 case 'organise':homeEdit();break;
 case 'hideShelf':hiddenShelves=hiddenShelves.includes(v)?hiddenShelves.filter(k=>k!==v):[...hiddenShelves,v];persistHome();break;
 case 'moveShelf':moveIn(mediaOrder,id,+key);persistHome();break;
 case 'defaultShelves':mediaOrder=Object.keys(shelfNames);hiddenShelves=[];persistHome();break;
 case 'repeat':video.loop=!video.loop;$('#repeatTrack').setAttribute('aria-pressed',String(video.loop));break;
 case 'silence':video.muted=!video.muted;$('#muteAudio').innerHTML=ic(video.muted?'VolumeX':'Volume2');break;
 case 'queue':showQueue();break;
 case 'queued':play(byId(v),true);break;
 default:return false
 }
 return true
}
