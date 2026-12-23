'use strict';
const themes={
 lagoon:['Lagoon','#080e13','#51efce','#123e44'],
 iris:['Iris','#100f1b','#b9a3ff','#43376e'],
 ember:['Ember','#170f10','#ffac72','#643329'],
 lime:['Lime','#0c0e10','#c0fa50','#35481c'],
 daylight:['Daylight','#f2f5f8','#006e65','#aedcd3']
};
function applyLook(){
 if(!Object.hasOwn(themes,prefs.theme))prefs.theme='lagoon';
 const root=document.documentElement;
 if(root){
  root.dataset.theme=prefs.theme;root.dataset.motion=prefs.reduceMotion?'off':'on';
  root.dataset.page=tab;
  $('meta[name="theme-color"]')?.setAttribute('content',themes[prefs.theme][1])
 }
}
function toggleButton(key,label){
 return `<button role="switch" aria-checked="${!!prefs[key]}" aria-label="${e(label)}" class="switch" data-a="pref" data-v="${key}"><i></i></button>`
}
function switchRow(key,label,description){
 return `<div class="optionLine row spread"><div class="grow"><b>${label}</b><small>${description}</small></div>${toggleButton(key,label)}</div>`
}
function themeCards(){
 return Object.entries(themes).map(([id,[label,base,accent,cover]])=>
 `<button class="themeChoice" data-a="theme" data-v="${id}" style="--sw-bg:${base};--sw-ink:${accent};--sw-cover:${cover}" aria-pressed="${prefs.theme===id}"><span class="swatch"><i></i><i></i><i></i></span><span>${label} ${id===prefs.theme?ic('CircleCheck'):''}</span></button>`).join('')
}
function settings(){
 main.innerHTML=title('Settings','Personalise Pulse TV on this device.')+
 `<div class="settingsGrid">
  <section class="config appearance"><h2>Theme</h2><div class="themes">${themeCards()}</div>
   ${switchRow('reduceMotion','Reduce motion','Turn off transitions and hover effects.')}
  </section>
  <section class="config"><h2>Channel availability</h2>
   ${switchRow('availableOnly','Available only','Show only streams that played here in the last 30 minutes on Home and Live TV.')}
   ${switchRow('hideFailed','Hide failed streams','Hide unsuccessful streams for 30 minutes.')}
   ${pref('checkList','','Signal','Check channels','Choose a category and test a batch of direct feeds.')}
   ${pref('resetChecks','','RotateCcw','Clear playback checks','Remove saved success and failure results.')}
  </section>
  <section class="config"><h2>Playback</h2>
   ${switchRow('startMuted','Start muted','Open the Pulse player with sound off.')}
   ${android?switchRow('native','Prefer Android player','Use the in-app Android player for direct video. Pulse controls and playback checks are separate.'):''}
   ${pref('test','','CirclePlay','Test the player','Play the built-in stereo video.')}
   ${pref('import','','ListPlus','Add a source','Import a playlist, direct stream or XMLTV guide.')}
  </section>
  <section class="config"><h2>Profile &amp; history</h2>
   ${pref('rename','','Settings','Display name',prefs.name)}
   ${switchRow('history','Viewing history','Keep the last 30 channels on this device.')}
   ${pref('clear','History','Trash2','Clear history','Forget previously opened channels.')}
  </section>
  <section class="config"><h2>About Pulse TV</h2>
   ${pref('usage','','Info','How Pulse works','Playback, controls, privacy and sources.')}
   ${android?'':pref('iosHelp','','Smartphone','Add to iPhone or iPad','Install the web app from Safari.')}
   <small class="buildLabel">Pulse TV 2.0 · ${android?'Android':'Web'} · Malaysia time</small>
  </section></div>`;
}
function savedSettings(focus){
 set('prefs',prefs);applyLook();
 if(tab==='Settings'){
  settings();if(focus)$(focus)?.focus({preventScroll:true})
 }else if(tab==='Live TV'){library()}
 else if(tab==='Home')home()
}
function activeFeatures(){
 const shortlist=picks().filter(visibleChannel);
 const live=featured.map(([tvg,pic])=>[shortlist.find(c=>c.tvg===tvg)?.id,pic]).filter(([id])=>id);
 if(live.length)return live;
 const available=[...new Set([...shortlist,...channels.filter(verified)])];
 return available.slice(0,4).map(c=>[c.id,c.group==='Sports'?'football':c.group==='News'?'city':'sarawak'])
}
function hero(){
 const features=activeFeatures();
 const el=$('#hero');
 if(!features.length){
  el.innerHTML=`${art('sarawak')}<div class="hero-body"><div class="kicker">${ic('Signal')} AVAILABLE ONLY</div><h1>Find a stream</h1><p>Check direct channels on this device to build your list.</p><div class="hero-actions">${button('checkList','',ic('CircleCheck')+'Check channels','btn primary')}${button('allAgain','','Show all','btn secondary')}</div></div>`;return
 }
 slide=(slide+features.length)%features.length;
 const [id,pic]=features[slide],c=byId(id),p=current(c),name=c.tvg==='LoveNature.ca@HD'?'Love Nature':c.name;
 const info=[c.group,c.lang||c.quality,c.country].filter(Boolean);
 el.innerHTML=`${art(pic)}
 <div class="hero-body"><div class="kicker"><span class="live">${ic('AudioLines')} LIVE TV</span>${verified(c)?'PLAYED HERE':pickFor(c)?'CHANNEL PICK':e(c.source)}</div>
 <h1>${e(name)}</h1>
 <div class="meta">${info.map(e).join('<i></i>')}</div>
 ${p?'<span class="showname cut">'+tm(p.start)+' · '+e(p.title)+'</span>':''}
 <div class="hero-actions">${openLink(c,ic(c.url?'Play':'Tv',c.url?'filled':'')+(c.url?'Watch live':'Open channel'),'btn primary')}${heart(id,'save-hero')}</div>
 </div>
 ${features.length>1?`<div class="switcher"><div class="dots">${features.map(([ch],i)=>button('slide',i,'',i===slide?'selected':'','Feature '+byId(ch).name)).join('')}</div><div class="row">${ib('prevSlide','','ChevronLeft','Previous feature','circle')}${ib('nextSlide','','ChevronRight','Next feature','circle')}</div></div>`:''}`
}
function station(c){
 const pick=pickFor(c);
 const mark=pick?'<span class="pickLogo">'+pick[3]+'</span>':c.directory?'<span class="worldTitle">'+e(c.name)+'</span>':logo(c);
 const sub=c.directory&&!pick?[c.country,c.quality].filter(Boolean).join(' · '):c.name;
 const pin=isFav(c.id)?'<span class="pin">'+ic('Heart','filled')+'</span>':'';
 const badge=verified(c)?'<span class="checkedMark">'+ic('CircleCheck')+'</span>':'';
 return openLink(c,`<span class="tileArt tone-${pick?pick[2]:c.directory?'global':c.custom?'local':c.id}">${mark}${pin}${badge}</span><span class="stationLabel"><span class="cut">${e(sub)}</span>${ic(c.url?'Play':providerIcon,c.url?'filled':'')}</span>`,'station')
}
function rail(heading,list,action='nav',val='Live TV',label='View all'){
 const shown=list.filter(visibleChannel).slice(0,22);
 return shown.length?`<section class="section"><div class="railhead"><h2>${heading}</h2>${button(action,val,label,'link')}</div><div class="rail">${shown.map(station).join('')}</div></section>`:''
}
function quick(){
 const list=[...fromIds(fav),...custom,...picks()];
 if(prefs.availableOnly)list.push(...channels.filter(verified));
 return [...new Set(list)].filter(visibleChannel)
}
function home(){
 const checked=channels.filter(verified);
 main.innerHTML=`<section class="hero" id="hero" aria-label="Featured channels" aria-live="polite"></section>
 ${rail('Quick tune',quick(),'filter',prefs.availableOnly?'All':'Picks',prefs.availableOnly?'All playable':'View picks')}
 ${prefs.availableOnly?(checked.length?`<div class="section row spread panelStatus">${ic('CircleCheck')}<span class="grow">Available only</span>${button('allAgain','','Show all','link')}</div>`:''):rail('Played on this device',checked,'only','','Available only')}
 ${rail('Recently opened',fromIds(recent),'recent','','History')}
 <section class="section"><div class="railhead"><h2>Browse by category</h2>${button('categories','','All categories','link')}</div>
 <div class="genres">${groups.map(([name,pic])=>button('filter',name,art(pic)+'<span>'+name+'</span>','category')).join('')}</div></section>
 ${browseDirectory()}
 ${rail('Malaysia',channels.filter(c=>c.code==='MY'&&c.group!=='Radio'),'filter','Malaysia','Local channels')}
 ${prefs.availableOnly?'':rail('Explore more',channels.filter(c=>c.url&&c.group!=='Radio'&&!c.note&&!pickFor(c)),'filter','In-app')}
 ${rail('Live radio',stations.filter(c=>c.group==='Radio'),'filter','Radio')}
 <div class="section hint row wrap">${button('checkList','',ic('Signal')+'Check channels','link')}<span class="spacer"></span>${button('import','',ic('ListPlus')+'Add a playlist','link')}</div>`;
 hero();let x0,y0;const h=$('#hero');
 h.ontouchstart=ev=>{x0=ev.touches[0].clientX;y0=ev.touches[0].clientY};
 h.ontouchend=ev=>{const dx=ev.changedTouches[0].clientX-x0;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(ev.changedTouches[0].clientY-y0))changeSlide(slide+(dx<0?1:-1))};
}
function changeSlide(i){
 const n=activeFeatures().length;if(!n)return;
 slide=(i+n)%n;const a=document.activeElement?.dataset.a;hero();
 if(a&&/Slide$/.test(a))$('#hero [data-a="'+a+'"]')?.focus({preventScroll:true})
}


function connecting(c,caption){
 return `<span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><strong>${e(c.name)}</strong><small>${e(caption)}…</small>`
}
function finishLaunch(){
 const boot=$('#boot');
 if(!boot||typeof requestAnimationFrame!=='function')return;
 const done=()=>{
  if(!boot.isConnected)return;
  boot.classList.add('ready');boot.setAttribute('aria-hidden','true');
  setTimeout(()=>boot.remove(),prefs.reduceMotion?0:520)
 };
 requestAnimationFrame(()=>requestAnimationFrame(done));
 setTimeout(done,2200);
 document.addEventListener('scroll',()=>$('#head').classList.toggle('scrolled',window.scrollY>48),{passive:true});
 if(location.protocol==='https:'&&'serviceWorker' in navigator&&document.querySelector('link[rel="manifest"]')){
  navigator.serviceWorker.register('./worker.js').catch(()=>{})
 }
}

