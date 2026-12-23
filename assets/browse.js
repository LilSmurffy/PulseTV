'use strict';
let matched=[],genreFilter='',optionMode='',optionQuery='',queue=[];
const direct=c=>!!c.url;
function genreName(g){return g==='Undefined'?'Uncategorised':g}
function primaryGroup(c){return genreName(c.group)}
function sourceMatches(c){
 switch(filter){
  case 'All':return true;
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
 const opts=['All','IPTV-org','Malaysia','In-app','Providers',...(custom.length?['Imported']:[]),'Radio'];
 main.innerHTML=title('Live TV',fmt(channels.length)+' channels and stations',add())+
 `<label class="find">${ic('Search')}<input type="search" id="query" value="${e(query)}" placeholder="Search channels, countries or shows" autocomplete="off" aria-label="Search channels"></label>`+
 chips(opts,filter,'chip')+filterMenu()+
 `<div class="syncBar row spread"><small id="directory-status" role="status"></small>${button('refreshDir','',ic('RefreshCw')+'Refresh','link')}</div><div id="results"></div>`;
 $('#query').oninput=ev=>{query=ev.target.value;limit=60;results()};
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
 matched=channels.filter(c=>{
  if(!sourceMatches(c)||!inRegion(c)||!inGenre(c))return false;
  if(!words.length)return true;
  const haystack=(c.terms||[c.name,c.source,c.group,c.tvg,c.lang,c.country,c.code].join(' ').toLowerCase())+' '+(current(c)?.title||'').toLowerCase();
  return words.every(w=>haystack.includes(w))
 });
 if(sortMode==='name')matched.sort((a,b)=>a.name.localeCompare(b.name));
 if(sortMode==='country')matched.sort((a,b)=>(a.country||'').localeCompare(b.country||'')||a.name.localeCompare(b.name));
 const clear=filter!=='All'||genreFilter||countryFilter||words.length;
 const top=`<div class="row spread resulthead"><b>${fmt(matched.length)} ${matched.length===1?'result':'results'}${sortMode==='default'?'':sortMode==='name'?' · A–Z':' · Country'}</b>${clear?button('nav','Live TV','Clear filters','link'):''}</div>`;
 $('#results').innerHTML=top+(matched.length?`<div class="grid">${matched.slice(0,limit).map(c=>channelRow(c)).join('')}</div>${matched.length>limit?button('more','',`Show more (${fmt(matched.length-limit)} left)`,'btn more'):''}`:empty('Search','No matches','Try another category or a shorter search.',button('nav','Live TV','Clear filters','btn')));
}
function browseDirectory(){
 return `<section class="section international"><div class="row spread"><div><h2>World TV</h2><small>${fmt(catalogue.length)} streams · ${new Set(catalogue.flatMap(x=>x.genres)).size} categories · IPTV-org</small></div>${button('filter','IPTV-org','Browse'+ic('ChevronRight'),'link')}</div>
 <div class="chips">${button('filter','Malaysia',ic('Globe')+'Malaysia','chip highlight')}${['Movies','Sports','News','Kids','Music','Documentary','Series','Travel'].map(k=>button('world',k,k,'chip')).join('')}${button('categories','','All categories','chip')}</div></section>`
}
function channelCaption(c,p){
 if(p)return p.title;
 if(c.directory)return [c.country,genreFilter&&c.genres.includes(genreFilter)?genreName(genreFilter):primaryGroup(c),c.quality,c.note].filter(Boolean).join(' · ');
 if(!c.url)return c.source+(android?' · In-app page':' · Website');
 return c.group+' · Direct'
}
function setQueue(c){
 const base=tab==='Live TV'&&matched.includes(c)?matched:tab==='My list'&&selectedList==='Favourites'?fromIds(fav):c.directory?channels.filter(x=>x.directory||x.alsoDirectory):c.custom?custom:stations;
 queue=base.filter(x=>x.url&&(c.group==='Radio')===(x.group==='Radio')).map(x=>x.id);
 if(!queue.includes(c.id))queue.unshift(c.id);
}
function zap(step){
 if(!playing)return;
 const ids=queue.filter(id=>byId(id)?.url);
 if(ids.length<2)return toast('No other streams in this selection');
 const id=ids[(ids.indexOf(playing.id)+step+ids.length)%ids.length];play(byId(id),true)
}
