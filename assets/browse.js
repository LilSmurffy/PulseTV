'use strict';
let matched=[],genreFilter='',optionMode='',optionQuery='',queue=[];
const direct=c=>!!c.url;
// Only URLs that reached advancing video during the release check.
// Device results remain independent and never inherit this list as a successful check.
const spotlight=[
 ['BBCEarth.uk@US','u1mrtt7s1m0q2gc','earth','<b>BBC</b> EARTH'],
 ['FIFAPlus.uk@English','u1cwlw51ux6mq3','fifa','FIFA<span>+</span>'],
 ['UpinIpinChannel.my@HD','u1ilxp74lq2b8u','kids','Upin <span>&amp;</span> Ipin'],
 ['DW.de@English','u1v7roxz1pnb4cx','de','<i>D</i><i>W</i>'],
 ['LoveNature.ca@HD','u15f7mtvj96emn','nature','love <b>nature</b>'],
 ['beINSPORTSXTRA.us@SD','u1hqph4a16yw6cw','sport','beIN <b>XTRA</b>'],
 ['AlJazeera.qa@English','u1cx306bjvffex','aje','AL JAZEERA'],
 ['TRTWorld.tr@SD','u1vi090gegvosy','trt','TRT <b>WORLD</b>'],
 ['HistoryHit.uk@SD','ub6fjhr8bvg6t','history','HISTORY <b>HIT</b>'],
 ['CNAOriginals.sg@SD','uwbc2xdkr86gx','cna','CNA <b>ORIGINALS</b>'],
 ['FIFAPlusWomen.uk@English','u1xjud4sv7r1su','sport','FIFA+ Women'],
 ['CuriosityNOW.de@EN','u1ylh87i1v5dga4','curiosity','Curiosity NOW'],
 ['ACCDigitalNetwork.us@SD','u1l3owj5xskp0r','fifa','ACC <b>Digital</b>']
];
const pickMap=new Map(spotlight.map(row=>[row[0],row]));
function pickFor(c){const row=pickMap.get(c.tvg);return row&&c.directory&&reportKey(c)===row[1]?row:null}
function picks(){return channels.filter(pickFor).sort((a,b)=>spotlight.indexOf(pickFor(a))-spotlight.indexOf(pickFor(b)))}
function genreName(g){return g==='Undefined'?'Uncategorised':g}
function primaryGroup(c){return genreName(c.group)}
function sourceMatches(c){
 switch(filter){
  case 'All':return true;
  case 'New':return newLinks.has(c.url);
  case 'Picks':return !!pickFor(c);
  case 'IPTV-org':return !!(c.directory||c.alsoDirectory);
  case 'Malaysia':return c.code==='MY';
  case 'In-app':return direct(c);
  case 'Providers':return !direct(c);
  case 'Imported':return !!c.custom;
  case 'Radio':return c.group==='Radio';
  default:return (c.genres||[c.group]).includes(filter)
 }
}
function inGenre(c){return !genreFilter||(c.genres||[c.group]).includes(genreFilter)}
function inRegion(c){return !countryFilter||(c.code||'--')===countryFilter}
function regionLabel(code){return code==='--'?'Other regions':countryName(code)}
function filterMenu(){
 return `<div class="filters">${button('options','genre',ic('LayoutGrid')+'<span class="cut">'+e(genreName(genreFilter)||'Categories')+'</span>'+ic('ChevronDown'),'filterBtn '+(genreFilter?'highlight':''))}${button('options','country',ic('Earth')+'<span class="cut">'+e(countryFilter?regionLabel(countryFilter):'Countries')+'</span>'+ic('ChevronDown'),'filterBtn '+(countryFilter?'highlight':''))}${ib('sort','','AlignLeft','Change sorting','sortBtn '+(sortMode!=='default'?'accent':''))}</div>`
}
function library(){
 const opts=['Picks','Malaysia','All','IPTV-org','New','In-app','Providers',...(custom.length?['Imported']:[]),'Radio'];
 main.innerHTML=title('Live TV',filter==='Picks'?'Tested during the release check. Check again on this device.':fmt(channels.length)+' channels and stations','<div class="row">'+button('nav','TV guide',ic('CalendarDays')+'TV guide','btn miniBtn')+add()+'</div>')+
 `<label class="find">${ic('Search')}<input type="search" id="query" value="${e(query)}" placeholder="Search channels, countries or shows" autocomplete="off" aria-label="Search channels"></label>`+
 chips(opts,filter,'chip')+filterMenu()+checkBar()+
 `<div class="syncBar row spread"><small id="directory-status" role="status"></small>${button('refreshDir','',ic('RefreshCw')+'Refresh','link')}</div><div id="results"></div>`;
 $('#query').oninput=ev=>{stopChecks();checkSummary='';query=ev.target.value;limit=60;results()};
 results();updateStatus();$('.chips .selected')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function options(mode){
 optionMode=mode;optionQuery='';
 show(mode==='country'?'Choose country':'Choose category',
 `<label class="find">${ic('Search')}<input id="option-query" type="search" placeholder="Filter ${mode==='country'?'countries':'categories'}" aria-label="Filter list"></label><div id="option-list"></div>`);
 $('#option-query').oninput=evt=>{optionQuery=evt.target.value;paintOptions()};paintOptions();
}
function paintOptions(){
 const isCountry=optionMode==='country', map=new Map(),active=isCountry?countryFilter:genreFilter;
 const q=optionQuery.trim().toLowerCase();
 let total=0;
 for(const c of channels){
  if(!sourceMatches(c)||!(isCountry?inGenre(c):inRegion(c)))continue;
  total++;
  for(const key of isCountry?[c.code||'--']:c.genres||[c.group])map.set(key,(map.get(key)||0)+1)
 }
 const name=k=>isCountry?regionLabel(k):genreName(k);
 const keys=[...map.keys()].filter(k=>!q||[k,name(k)].join(' ').toLowerCase().includes(q)).sort((a,b)=>name(a).localeCompare(name(b)));
 if(isCountry&&keys.includes('MY'))keys.unshift(...keys.splice(keys.indexOf('MY'),1));
 const row=(v,n,count)=>button('choose',v,`<span class="grow cut">${e(n)}</span><small>${fmt(count)}</small>${ic(active===v?'Check':'ChevronRight')}`,'optionRow '+(active===v?'accent':''));
 $('#option-list').innerHTML=row('',isCountry?'All countries':'All categories',total)+keys.map(k=>row(k,name(k),map.get(k))).join('')+(!keys.length?'<p>No matches. Try a different filter.</p>':'')
}
function results(){
 const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 selection=channels.filter(c=>{
  if(!sourceMatches(c)||!inRegion(c)||!inGenre(c))return false;
  if(!words.length)return true;
  const haystack=(c.terms||[c.name,c.source,c.group,c.tvg,c.lang,c.country,c.code].join(' ').toLowerCase())+' '+(current(c)?.title||'').toLowerCase();
  return words.every(w=>haystack.includes(w))
 });
 if(filter==='Picks')selection.sort((a,b)=>spotlight.indexOf(pickFor(a))-spotlight.indexOf(pickFor(b)));
 matched=selection.filter(visibleChannel);
 updateChecks();
 if(sortMode==='default'&&!prefs.availableOnly)matched.sort((a,b)=>Number(verified(b))-Number(verified(a)));
 if(sortMode==='name')matched.sort((a,b)=>a.name.localeCompare(b.name));
 if(sortMode==='country')matched.sort((a,b)=>(a.country||'').localeCompare(b.country||'')||a.name.localeCompare(b.name));
 const clear=filter!=='All'||genreFilter||countryFilter||words.length;
 const top=`<div class="row spread resulthead"><b>${fmt(matched.length)} ${matched.length===1?'result':'results'}${sortMode==='default'?'':sortMode==='name'?' · A–Z':' · Country'}</b>${clear?button('filter','All','Clear filters','link'):''}</div>`;
 $('#results').innerHTML=top+(matched.length?`<div class="grid">${matched.slice(0,limit).map(c=>channelRow(c)).join('')}</div>${matched.length>limit?button('more','',`Show more (${fmt(matched.length-limit)} left)`,'btn more'):''}`:noResults());
}
function noResults(){
 if(filter==='Picks'&&!selection.length&&!query&&!countryFilter&&!genreFilter)return empty('Tv','No current picks','The directory has changed. Browse and check other channels.',button('filter','All','All channels','btn primary'));
 if(filter==='New'&&!newLinks.size)return empty('RefreshCw','No new channels yet','Refresh the directory to find additions since the previous list.',button('refreshDir','','Refresh directory','btn'));
 if(batch&&prefs.availableOnly)return empty('Signal','Checking playback…','Streams appear here as soon as their video starts advancing.','');
 if(prefs.availableOnly&&selection.length)return empty('Signal','No recent playback here','Test public video channels or turn off Available only and watch a stream. Checks expire in 30 minutes.',(selection.some(checkable)?button('batch','','Check channels','btn primary'):'')+button('allAgain','','Show all','text-btn'));
 if(selection.length&&prefs.hideFailed)return empty('WifiOff','Recent failures hidden','Change your channel settings to try these streams again.',button('settings','','Settings','btn'));
 return empty('Search','No matches','Try another category or a shorter search.',button('filter','All','Clear filters','btn'))
}
function browseDirectory(){
 return `<section class="section international"><div class="row spread"><div><h2>World TV</h2><small>${fmt(catalogue.length)} streams · ${new Set(catalogue.flatMap(x=>x.genres)).size} categories · IPTV-org</small></div>${button('filter','IPTV-org','Browse'+ic('ChevronRight'),'link')}</div>
 <div class="chips">${button('filter','Malaysia',ic('Globe')+'Malaysia','chip highlight')}${button('filter','Picks',ic('Tv')+'Picks','chip')}${['Movies','Sports','News','Kids','Music','Documentary','Series','Travel'].map(k=>button('world',k,k,'chip')).join('')}${button('categories','','All categories','chip')}</div></section>`
}
function channelCaption(c,p){
 if(p)return p.title;
 if(c.directory)return [c.country,genreFilter&&c.genres.includes(genreFilter)?genreName(genreFilter):primaryGroup(c),c.quality,c.note].filter(Boolean).join(' · ');
 if(!c.url)return c.source+(android?' · In-app page':' · Website');
 return c.group+' · Direct'
}
function setQueue(c){
 const base=libraryQueue(c)??(tab==='Live TV'&&matched.includes(c)?matched:tab==='My list'&&selectedList==='Favourites'?fromIds(fav):tab==='Home'&&pickFor(c)?picks():c.directory?channels.filter(x=>x.directory||x.alsoDirectory):c.custom?custom:stations);
 queue=base.filter(x=>(x.url||x.file)&&(isAudio(x)||isVod(x)||visibleChannel(x))&&isAudio(x)===isAudio(c)&&x.media===c.media&&(c.group==='Radio')===(x.group==='Radio')).map(x=>x.id);
 if(!queue.includes(c.id))queue.unshift(c.id);
}
function zap(step){
 if(!playing)return;
 const ids=queue.filter(id=>{const c=byId(id);return (c?.url||c?.file)&&(id===playing.id||isAudio(c)||isVod(c)||visibleChannel(c))});
 if(ids.length<2)return toast('No other streams in this selection');
 const id=ids[(ids.indexOf(playing.id)+step+ids.length)%ids.length];play(byId(id),true)
}
