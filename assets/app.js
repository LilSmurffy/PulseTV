'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], e=escapeText;
const main=$('#main'),modal=$('#modal'),player=$('#player');
const android=location.href.startsWith('file:///android_asset/');
const providerIcon=android?'Tv':'ArrowUpRight';
const ic=(n,k='')=>`<svg class="${k}" width="24" height="24" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[n]||''}</svg>`;
const button=(a,v,html,k='',label='')=>`<button data-a="${a}" data-v="${e(v)}" class="${k}" ${label?'aria-label="'+e(label)+'" title="'+e(label)+'"':''}>${html}</button>`;
const ib=(a,v,n,label,k='')=>button(a,v,ic(n),'icon '+k,label);
const launch=(url,html,k='',name='',id='')=>`<a class="${k}" href="${e(url)}" ${android?'':'target="_blank" rel="noopener noreferrer"'} data-open="${e(id)}" ${name?'aria-label="'+e(name)+'" title="'+e(name)+'"':''}>${html}</a>`;
const openLink=(c,html,k)=>c.url?button('play',c.id,html,k,'Play '+c.name):launch(c.page,html,k,'Open '+c.name+' on '+c.source,c.id);
const brand=`<svg aria-hidden="true" viewBox="10 11 82 74" stroke="currentColor" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M16 39v18m15-31v44m16-53 34 23q11 8 0 16L47 79"/><path d="M47 39v18l13-9z" stroke-width="5" fill="currentColor"/></svg><span>Pulse<i>TV</i></span>`;
function get(k,f){try{return JSON.parse(localStorage.getItem('ptv.'+k))??f}catch{return f}}
function set(k,x){try{localStorage.setItem('ptv.'+k,JSON.stringify(x));return true}catch{return false}}
let fav=get('fav',[]),recent=get('recent',[]),custom=get('custom',[]),prefs=get('prefs',{name:'Pulse Viewer',native:false,history:true}),epg=get('guide',{}),reminders=get('reminders',[]);
let channels,lookup,tab='Home',slide=0,filter='All',query='',limit=60,guideLoading=false,guideError='',requested=false,noticeTimer,selectedList='Favourites',savedFocus,mode='url',abortFetch,kind;
function rebuild(){channels=[...custom,...stations,...prepareDirectory()];lookup=new Map(channels.map(c=>[c.id,c]))}rebuild();
const byId=id=>lookup.get(id), fromIds=a=>a.map(byId).filter(Boolean), isFav=id=>fav.includes(id);
const art=s=>`<div class="art ${s}"><div></div></div>`;
const heart=(id,cls='icon')=>button('fav',id,ic('Heart',isFav(id)?'filled':''),cls+(isFav(id)?' saved':''),(isFav(id)?'Remove ':'Save ')+byId(id).name+(isFav(id)?' from':' to')+' favourites');
function toast(t){const o=$('#notice');o.textContent=t;o.classList.add('on');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>o.classList.remove('on'),2900)}
function logo(c){
 if(c.directory)return `<span class="logo countryMark" aria-hidden="true">${e(c.code||'TV')}${c.quality?'<em>'+e(c.quality)+'</em>':''}</span>`;
 const special={tv3:'TV3',tv1:'tv<sub>1</sub>',tv2:'tv<sub>2</sub>',tv6:'tv<sub>6</sub>',tv9:'tv<sub>9</sub>',sukan:'SUKAN<span>rtm</span>',awani:'<span>astro</span><span>AWANI</span>','8tv':'8<span>TV</span>',tvs:'tv<span>s</span>',dw:'DW'};
 const label=c.custom?c.name.split(/\s+/).map(s=>s[0]).join('').toUpperCase().slice(0,3):c.name;
 return `<span aria-hidden="true" class="logo ${c.id==='8tv'?'eight':c.id} ${special[c.id]?'':'word'} ${c.custom?'custom':''}">${special[c.id]||e(label)}</span>`;
}
function updateTime(){if($('#time'))$('#time').textContent=tm(Date.now())}
function head(){
 const nav=[['Home','House'],['Live TV','Tv'],['TV guide','CalendarDays'],['My list','Heart']].map(([t,n])=>button('nav',t,ic(n)+t,'nav '+(tab===t?'selected':''))).join('');
 const initials=prefs.name.trim().split(/\s+/).map(w=>w[0]).join('').toUpperCase().slice(0,2);
 $('#head').innerHTML=`<div class="bar">${button('nav','Home',brand,'brand','Pulse TV home')}<nav aria-label="Main">${nav}</nav><div class="tools"><time id="time" title="Malaysia time"></time><span class="divide"></span>${ib('search','','Search','Search channels')}${ib('import','','ListPlus','Add playlist or stream')}${button('profile','',e(initials),'avatar','Profile and settings')}</div></div>`;
 $('#bottom').innerHTML=nav;updateTime()
}
function navigate(t,f='All',find=false){
 closeDialog();tab=t;countryFilter='';sortMode='default';genreFilter=groups.some(([g])=>g===f)?f:'';filter=genreFilter?'All':f;query='';limit=60;render();scrollTo(0,0);if(find)$('#query').focus();
}
function render(){head();if(tab==='Home')home();else if(tab==='Live TV')library();else if(tab==='TV guide')guide();else myList()}
function hero(){
 const [id,pic]=featured[slide],c=byId(id),p=current(c);
 $('#hero').innerHTML=`${art(pic)}<div class="hero-body"><div class="eyebrow"><span class="live">LIVE TV</span> ${c.tvg?'CH '+c.tvg:'MALAYSIA'}</div>
 <h1>${e(c.name)}</h1><div class="meta">${e(c.group)}<i></i>${c.lang}<i></i>${c.source}</div>
 ${p?'<b class="cut showname">'+tm(p.start)+' · '+e(p.title)+'</b>':''}
 <div class="hero-actions">${openLink(c,ic('Play','filled')+'Watch live'+(c.url?'':ic(providerIcon)),'btn primary')}${heart(id,'save-hero')}</div></div>
 <div class="switcher"><div class="dots">${featured.map(([ch],i)=>button('slide',i,'',i===slide?'selected':'','Feature '+byId(ch).name)).join('')}</div><div class="row">${ib('prevSlide','','ChevronLeft','Previous feature','circle')}${ib('nextSlide','','ChevronRight','Next feature','circle')}</div></div>`;
}
function station(c){
 const mark=c.directory?'<span class="worldTitle">'+e(c.name)+'</span>':logo(c);
 return openLink(c,mark+ic(c.url?'Play':providerIcon,c.url?'corner filled':'corner')+(isFav(c.id)?'<span class="pin">'+ic('Heart','filled')+'</span>':''),'station');
}
const rail=(title,list,action='nav',val='Live TV',label='View all')=>list.length?`<section class="section"><div class="railhead"><h2>${title}</h2>${button(action,val,label+ic('ChevronRight'),'link')}</div><div class="rail">${list.slice(0,22).map(station).join('')}</div></section>`:'';
function quick(){return [...new Set([...fromIds(fav),...custom,...stations.filter(c=>c.group!=='Radio')])]}
function home(){
 main.innerHTML=`<section class="hero" id="hero" aria-label="Featured channels" aria-live="polite"></section>
 ${rail('Quick tune',quick(),'nav','Live TV','All channels')}
 ${browseDirectory()}
 ${rail('Recently opened',fromIds(recent),'recent','','History')}
 <section class="section"><div class="railhead"><h2>Browse by category</h2></div><div class="genres">${groups.map(([name,pic])=>button('filter',name,art(pic)+name+ic('ChevronRight'),'category')).join('')}</div></section>
 ${rail('Play in Pulse',channels.filter(c=>c.url&&c.group!=='Radio'),'filter','In-app')}
 ${rail('Live radio',stations.filter(c=>c.group==='Radio'),'filter','Radio')}
 <div class="section hint row wrap">${ic(providerIcon)} ${android?'Provider page in Pulse':'Opens the provider website'} ${ic('Play','accent filled')} Plays in Pulse <span class="spacer"></span>${button('import','',ic('ListPlus')+'Add a playlist','link')}</div>`;
 hero();let x0,y0;const h=$('#hero');
 h.ontouchstart=ev=>{x0=ev.touches[0].clientX;y0=ev.touches[0].clientY};
 h.ontouchend=ev=>{const dx=ev.changedTouches[0].clientX-x0;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(ev.changedTouches[0].clientY-y0))changeSlide(slide+(dx<0?1:-1))};
}
function changeSlide(i){slide=(i+featured.length)%featured.length;const a=document.activeElement?.dataset.a;hero();if(a&&/Slide$/.test(a))$('#hero [data-a="'+a+'"]').focus({preventScroll:true})}
function record(id){if(!prefs.history||!byId(id))return;recent=[id,...recent.filter(i=>i!==id)].slice(0,30);set('recent',recent)}
function toggle(id){
 fav=isFav(id)?fav.filter(i=>i!==id):[id,...fav];set('fav',fav);
 if(tab==='My list'&&selectedList==='Favourites'&&!modal.open)myList();
 if(tab==='Home'&&$('.rail'))$('.rail').innerHTML=quick().slice(0,22).map(station).join('');
 for(const b of $$('[data-a="fav"]'))if(b.dataset.v===id){
 const k=isFav(id); b.classList.toggle('saved',k);b.querySelector('svg').classList.toggle('filled',k);
 b.title=(k?'Remove ':'Save ')+byId(id).name+(k?' from':' to')+' favourites';b.setAttribute('aria-label',b.title);
 }
 if(!modal.open)toast(isFav(id)?'Added to My list':'Removed from My list');
}
function channelRow(c,manage=false){
 const p=current(c);
 return `<div class="item">${openLink(c,`<span class="mini-logo">${logo(c)}</span><span class="grow"><b class="cut">${e(c.name)}</b><small class="cut">${ic(c.url?'Play':providerIcon,c.url?'accent filled':'')} ${e(channelCaption(c,p))}</small></span>`,'watch')}${manage?ib('delete',c.id,'Trash2','Remove '+c.name):heart(c.id)}</div>`;
}
const title=(name,desc,action='')=>`<div class="headline row spread wrap page"><div><h1>${e(name)}</h1>${desc?'<p>'+e(desc)+'</p>':''}</div>${action}</div>`;
const chips=(opts,selected,a)=>`<div class="chips">${opts.map(f=>button(a,f,e(f),'chip '+(f===selected?'selected':''))).join('')}</div>`;
const add=()=>button('import','',ic('Plus')+'Add source','btn primary miniBtn');
const empty=(n,t,d,btn)=>`<div class="empty">${ic(n)}<h3>${e(t)}</h3><p>${e(d)}</p>${btn||''}</div>`;
function myList(){
 let html=title('My list','Saved on this device',add())+chips(['Favourites','History','Reminders','Imports'],selectedList,'list');
 const key=selectedList,list=key==='Favourites'?fromIds(fav):key==='History'?fromIds(recent):custom;
 if(key==='Reminders'){
 const rows=reminders.filter(p=>byId(p.id)&&p.start>Date.now()).sort((a,b)=>a.start-b.start);
 html+=rows.length?`<p>Leave Pulse open for in-app reminders.</p><div class="proglist">${rows.map(p=>programme(p,p.id,true)).join('')}</div>`:empty('Bell','No reminders yet','Tap the bell beside an upcoming programme in the guide. Reminders appear while Pulse is open.',button('nav','TV guide','TV guide','btn'));
 }else if(list.length){
 if(key!=='Favourites')html+=`<div class="railhead"><p>${list.length} channels</p>${button('clear',key,ic('Trash2')+'Clear '+key.toLowerCase(),'text-btn')}</div>`;
 html+=`<div class="grid">${list.slice(0,limit).map(c=>channelRow(c,key==='Imports')).join('')}</div>${list.length>limit?button('more','','Show more','btn more'):''}`;
 }else if(key==='Imports')html+=empty('ListPlus','Add a source','Bring an M3U playlist or direct stream link.',add());
 else html+=empty(key==='History'?'History':'Heart',key==='History'?'No recent channels':'Your favourites go here',key==='History'?(prefs.history?'Open a channel to see it here.':'History is off in your profile.'):'Select the heart next to a channel to keep it handy.',button('nav','Live TV','Browse live TV','btn primary'));
 main.innerHTML=html;
}
function show(name,content){
 if(!modal.open)savedFocus=document.activeElement;
 modal.innerHTML=`<div class="inside"><div class="row spread dialoghead"><h2 id="dialog-title">${e(name)}</h2>${ib('close','','X','Close')}</div>${content}</div>`;
 modal.setAttribute('aria-labelledby','dialog-title');if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function closeDialog(){if(!modal.open)return;abortFetch?.abort();abortFetch=null;modal.close();modal.innerHTML='';if(savedFocus?.isConnected)savedFocus.focus({preventScroll:true})}
function pref(a,v,n,t,d){return button(a,v,ic(n)+`<span class="grow">${e(t)}<small>${e(d)}</small></span>`+ic('ChevronRight'),'pref')}
function profile(){
 show('Profile & settings',`<div class="row info">${ic('Lock')}<span class="grow"><b>${e(prefs.name)}</b><small>Local profile · Malaysia time</small></span>${button('rename','','Edit','link')}</div>`+
 pref('import','','ListPlus','Add a source','M3U playlists, direct streams or XMLTV')+
 pref('test','','CirclePlay','Test the player','Play a short offline video with sound')+
 (android?pref('native','','Tv',prefs.native?'Android player':'Pulse player','Both players run inside Pulse TV. The Android player has basic controls.'):'')+
 pref('history','','History','Viewing history · '+(prefs.history?'On':'Off'),'Remember recent channels on this device')+
 pref('usage','','Info','How Pulse works','Playback, privacy, controls and sources'));
}
function usage(){
 show('Using Pulse TV',`<div class="stack"><h3>World TV</h3><p>Choose Live TV → IPTV-org for the built-in playlist. Combine country, category and search. Tap Refresh for the latest list. Previous and Next follow your selection in the Pulse player.</p><h3>Watching</h3><p>${ic(providerIcon)} ${android?'opens the broadcaster’s page inside Pulse TV. Tap Back to Pulse TV at the top to return.':'opens the broadcaster’s website in a new tab.'} You may need to choose the channel or sign in there. ${ic('Play','accent filled')} plays a direct feed in Pulse. Availability depends on your region, connection and device.</p><p>Use HTTPS sources you have permission to watch. Encrypted services, custom headers and DASH are unsupported. If a host blocks requests, import the playlist file instead.</p><h3>Controls</h3><p>Swipe the featured banner or use its arrows. Use a remote’s directional pad and OK, or press / to search and Escape to go back. Browse while watching with the player’s minimise button.</p><h3>Privacy</h3><p>Your profile, playlists, favourites, reminders and guide stay in local storage. Avoid links containing private tokens on shared devices. Opening a channel or importing a link contacts its provider. The guide requests MYTV listings from weareblahs on GitHub Pages. Refresh contacts IPTV-org or its GitHub mirror. Pulse includes hls.js for compatible direct streams.</p><h3>Sources</h3><p>Channel pages from RTMKlik, Tonton and the individual providers. Public links from weareblahs/freeview and iptv-org. Availability can change. Channel names belong to their respective owners.</p><small>Pulse TV 1.1 · Community edition · DM Sans and Lucide</small>${button('profile','','Back to settings','btn')}</div>`)
}

const stereo={id:'test',url:'stereo.mp4',name:'Stereo test',group:'Offline',source:'Pulse TV'};
let playing,video,hls,stall,sleepTimer,sleepEnd=0,returnTo;
function stop(){
  if(!playing)return;clearTimeout(stall);clearTimeout(sleepTimer);sleepEnd=0;playing=null;
  const old=hls;hls=null;old?.destroy();
  if(video){const oldVideo=video;video=null;oldVideo.onerror=oldVideo.onwaiting=oldVideo.onplaying=oldVideo.onpause=oldVideo.oncanplay=null;oldVideo.pause();oldVideo.removeAttribute('src');oldVideo.load()}
  player.innerHTML='';player.hidden=true;player.className='';main.inert=false;$('#head').inert=false;$('#bottom').inert=false;
  if(returnTo?.isConnected)returnTo.focus({preventScroll:true});
}
function playerSize(mini){
  player.className=mini?'mini':'big';
  main.inert=!mini;$('#head').inert=!mini;$('#bottom').inert=!mini;
  if(mini)player.classList.remove('wide');
  if(!mini)$('#player [data-a="stop"]').focus({preventScroll:true});
  else if(returnTo?.isConnected)returnTo.focus({preventScroll:true})
}
function nativePlayer(c){
 if(!android||!safeUrl(c?.url))return;
 stop();location.href='pulsetv://play?url='+encodeURIComponent(c.url);
}
async function play(c,force=false){
 if(!c?.url)return;
 closeDialog();if(!playing)returnTo=document.activeElement;stop();record(c.id);
 const demo=c===stereo,radio=c.group==='Radio';
 if(!demo&&!force)setQueue(c);
 if(!demo&&!radio&&android&&prefs.native&&!force){nativePlayer(c);return}
 playing=c;
 const title=c.directory?channelCaption(c,current(c)):current(c)?.title||c.group+' · '+c.source;
 player.hidden=false;
 player.innerHTML=`<div class="screenbar row">${ib('stop','','ArrowLeft','Close player')}<div class="grow"><h3 class="cut">${e(c.name)}</h3><small class="cut">${e(title)}</small></div>${demo?'':heart(c.id)}${ib('mini','','PictureInPicture2','Minimise player')}</div>
 <div class="stage">${radio?'<div class="radioface">'+ic('AudioLines')+'<h2>'+e(c.name)+'</h2></div>':''}<video controls playsinline preload="auto" ${demo?'loop':''}></video><div id="status" role="status">Connecting…</div></div>
 <div class="playtools row">${demo?'':ib('zap','-1','SkipBack','Previous stream')}${ib('toggle','','Play','Play or pause')}${demo?'':ib('zap','1','SkipForward','Next stream')}<span class="spacer"></span>${ib('sleep','','Moon','Sleep timer')}${android&&!demo&&!radio?ib('openNative','','MonitorPlay','Use built-in Android player'):''}${c.page?launch(c.page,ic(providerIcon),'icon','Open provider'):''}${ib('wide','','Expand','Expand video')}</div>
 <div class="miniBar">${button('max','',ic('Maximize2')+'<span class="cut">'+e(c.name)+'</span>','grow')}${ib('stop','','X','Close mini-player')}</div>${ib('wide','','Minimize','Exit expanded view','exitWide')}`;
 playerSize(false);
 const v=video=$('#player video'),status=$('#status');v.volume=.8;
 const isHls=/\.m3u8($|[?#])/i.test(c.url);
 const canHls=isHls&&typeof Hls!=='undefined'&&Hls.isSupported();
 const nativeHls=isHls&&v.canPlayType?.('application/vnd.apple.mpegurl');
 const paths=canHls?(nativeHls?['video','hls']:['hls','video']):['video'];
 let attempt=0,started=false;
 function start(){
  const id=++attempt,path=paths.shift();
  const active=()=>v===video&&playing===c&&id===attempt;
  function problem(){
   if(!active())return;
   clearTimeout(stall);
   if(!started&&paths.length){start();return}
   if(!started&&android&&!demo&&!radio&&!document.hidden&&player.classList.contains('big')&&!modal.open&&!sleepEnd){
    nativePlayer(c);return
   }
   status.hidden=false;status.innerHTML=`<div class="stack center"><b>Stream unavailable</b><small>Try another channel. Some feeds are offline or region restricted.</small><div class="row wrap">${button('retry','','Retry','btn primary miniBtn')}${android&&!demo&&!radio?button('openNative','','Android player','btn miniBtn'):''}${c.page?launch(c.page,'Open provider','btn miniBtn'):''}</div></div>`;
  }
  function waiting(){if(active()){clearTimeout(stall);stall=setTimeout(problem,started?19000:12000)}}
  if(id>1){
   v.onerror=v.onwaiting=null;
   const old=hls;hls=null;old?.destroy();v.removeAttribute('src');v.load();
   status.hidden=false;status.textContent='Trying another player…'
  }
  v.onerror=problem;v.onwaiting=waiting;
  v.onplaying=()=>{if(!active())return;started=true;clearTimeout(stall);status.hidden=true;$('#player [data-a="toggle"]').innerHTML=ic('Pause','filled')};
  v.onpause=()=>{if(active())$('#player [data-a="toggle"]').innerHTML=ic('Play','filled')};
  v.oncanplay=()=>{if(active()){clearTimeout(stall);status.hidden=true}};
  const resume=()=>{
   if(!active())return;
   v.play().catch(err=>{if(!active())return;if(err.name==='NotAllowedError'){clearTimeout(stall);status.hidden=true}else if(err.name!=='AbortError')problem()});
  };
  waiting();
  try{
   if(path==='hls'){
    const engine=hls=new Hls({enableWorker:false,maxBufferLength:25,backBufferLength:15});
    engine.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)problem()});
    engine.on(Hls.Events.MANIFEST_PARSED,resume);
    engine.loadSource(c.url);engine.attachMedia(v)
   }else{v.src=c.url;resume()}
  }catch{problem()}
 }
 start()
}
function pulseBack(){
 if(modal.open)closeDialog();
 else if(player.classList.contains('wide'))player.classList.remove('wide');
 else if(playing){stop();if(tab==='Home')home()}
 else if(tab!=='Home')navigate('Home');
 else if(android)location.href='pulsetv://exit';
}
function press(a,v,b){
 switch(a){
 case 'nav':selectedList='Favourites';navigate(v);break;
 case 'search':navigate('Live TV','All',true);break;
 case 'chip':filter=v;limit=60;countryFilter=genreFilter='';library();break;
 case 'options':options(v);break;
 case 'choose':if(optionMode==='country')countryFilter=v;else genreFilter=v;limit=60;closeDialog();library();break;
 case 'sort':sortMode=sortMode==='default'?'name':sortMode==='name'?'country':'default';limit=60;library();break;
 case 'categories':navigate('Live TV','IPTV-org');options('genre');break;
 case 'world':navigate('Live TV','IPTV-org');genreFilter=v;library();break;
 case 'refreshDir':refreshDirectory();break;
 case 'filter':navigate('Live TV',v);break;
 case 'recent':selectedList='History';navigate('My list');break;
 case 'list':selectedList=v;limit=60;myList();break;
 case 'more':limit+=60;if(tab==='Live TV')results();else if(tab==='My list')myList();else guide();break;
 case 'prevSlide':changeSlide(slide-1);break;
 case 'nextSlide':changeSlide(slide+1);break;
 case 'slide':changeSlide(+v);break;
 case 'fav':toggle(v);break;
 case 'profile':profile();break;
 case 'usage':usage();break;
 case 'rename':show('Your profile',`<div class="stack"><label class="field">Display name<input id="name" maxlength="36" value="${e(prefs.name)}"></label>${button('saveName','','Save','btn primary')}</div>`);break;
 case 'saveName':prefs.name=$('#name').value.trim()||prefs.name;set('prefs',prefs);head();profile();break;
 case 'history':case 'native':prefs[a]=!prefs[a];set('prefs',prefs);profile();break;
 case 'close':closeDialog();break;
 case 'import':sourceDialog();break;
 case 'xml':sourceDialog('xml','file');break;
 case 'method':sourceDialog(kind,v);break;
 case 'source':sourceDialog({'Playlist':'list','Stream':'stream','TV guide':'xml'}[v]);break;
 case 'submit':addSource();break;
 case 'refresh':loadGuide();break;
 case 'schedule':schedule(v);break;
 case 'remind':{
 const [id,t]=v.split(':');const p=epg[id]?.find(x=>x.start===+t);
 if(reminders.some(x=>x.id===id&&x.start===+t))reminders=reminders.filter(x=>x.id!==id||x.start!==+t);else if(p)reminders.push({...p,id});set('reminders',reminders);
 if(modal.open)schedule(id);else myList();break;
 }
 case 'delete':case 'clear':show(a==='clear'?'Clear '+v.toLowerCase()+'?':'Remove channel?',`<div class="stack"><p>${a==='delete'?e(byId(v).name)+' will be removed from this device.':v==='Imports'?'All imported channels and their favourites will be removed from this device.':'Your recent channels will be cleared.'}</p>${button('confirmed',v,'Remove','btn danger')}${button('close','','Cancel','text-btn')}</div>`);break;
 case 'confirmed':if(v==='History'){recent=[];set('recent',recent)}else{const ids=new Set(v==='Imports'?custom.map(c=>c.id):[v]);if(ids.has(playing?.id))stop();removeChannels(ids)}closeDialog();myList();break;
 case 'play':play(byId(v));break;
 case 'test':play(stereo);break;
 case 'stop':stop();if(tab==='Home')home();break;
 case 'mini':playerSize(true);break;
 case 'max':playerSize(false);break;
 case 'wide':player.classList.toggle('wide');$('#player '+(player.classList.contains('wide')?'.exitWide':'[data-a="wide"]')).focus();break;
 case 'toggle':if(video.paused)video.play().catch(()=>{});else video.pause();break;
 case 'retry':play(playing,true);break;
 case 'openNative':nativePlayer(playing);break;
 case 'zap':zap(+v);break;
 case 'sleep':show('Sleep timer',`<div class="stack"><p>${sleepEnd?'Playback stops at '+tm(sleepEnd)+' MYT.':'Stop playback after a set time.'}</p>${[15,30,45,60,0].map(t=>button('timer',t,t?t+' minutes':'Off','btn')).join('')}</div>`);break;
 case 'timer':clearTimeout(sleepTimer);sleepEnd=+v?Date.now()+(+v*60000):0;if(sleepEnd)sleepTimer=setTimeout(()=>{closeDialog();stop();toast('Sleep timer ended')},+v*60000);closeDialog();$('#player [data-a="sleep"]').classList.toggle('accent',!!sleepEnd);toast(sleepEnd?'Stops at '+tm(sleepEnd)+' MYT':'Sleep timer off');break;
 }
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button,a');if(!b)return;
 if(b.tagName==='A'){record(b.dataset.open);video?.pause();return}
 if(b.dataset.a)press(b.dataset.a,b.dataset.v,b)
});
modal.oncancel=ev=>{ev.preventDefault();closeDialog()};
modal.onclick=ev=>{if(ev.target===modal)closeDialog()};
document.addEventListener('keydown',ev=>{
 const k=ev.key,el=document.activeElement;
 if(k==='Escape'){ev.preventDefault();pulseBack();return}
 if(el.matches('input,textarea,select,video'))return;
 if(k==='/'&&!modal.open&&!player.classList.contains('big')){ev.preventDefault();navigate('Live TV','All',true);return}
 if(k==='MediaPlayPause'&&video){ev.preventDefault();press('toggle');return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k))return;
 if(player.classList.contains('wide')&&!modal.open){ev.preventDefault();$('#player .exitWide').focus();return}
 const scope=modal.open?modal:player.classList.contains('big')?player:document;
 const nodes=[...scope.querySelectorAll('a[href],button:enabled,input,textarea')].filter(n=>n.offsetWidth&&!n.closest('[inert]'));
 ev.preventDefault();
 if(!nodes.includes(el)){(scope===document&&$('#hero .primary')||nodes[0])?.focus();return}
 const r=el.getBoundingClientRect(),hor=k==='ArrowLeft'||k==='ArrowRight',sign=k==='ArrowLeft'||k==='ArrowUp'?-1:1;
 let best,score=Infinity;
 for(const n of nodes){
 const u=n.getBoundingClientRect(),dx=(u.left+u.right-r.left-r.right)/2,dy=(u.top+u.bottom-r.top-r.bottom)/2;
 const ahead=(hor?dx:dy)*sign,side=Math.abs(hor?dy:dx);
 if(ahead<3)continue;
 const val=ahead+side*3+side*side/(ahead+20);
 if(val<score){best=n;score=val}
 }
 if(best){best.focus({preventScroll:true});best.scrollIntoView({block:'nearest',inline:'nearest'})}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)video?.pause()});
let clock=tm(Date.now());
setInterval(()=>{
 const now=Date.now();
 if(clock!==tm(now)){clock=tm(now);updateTime();if(tab==='TV guide'&&!modal.open&&!playing&&!main.contains(document.activeElement))guide();if(tab==='Home'&&!modal.open&&!playing&&!$('#hero').contains(document.activeElement))hero()}
 const due=reminders.filter(p=>p.start<=now&&p.stop>now&&byId(p.id));
 if(reminders.some(p=>p.start<=now)){reminders=reminders.filter(p=>p.start>now);set('reminders',reminders)}
 if(due.length)toast(due.map(p=>p.title+' · '+byId(p.id).name).join(' / '));
},5000);
render();
restoreDirectory();
