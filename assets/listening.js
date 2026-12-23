'use strict';
function connecting(c,caption){
 const face=pickFor(c),group=c.group,local=!!c.media;
 const tone=face?face[2]:'global';
 const icon=face?'<span class="pickLogo">'+face[3]+'</span>':isAudio(c)?ic(local?'Music':'Radio'):ic(isVod(c)?'Clapperboard':'Tv');
 const sub=[c.country,c.quality||c.format||c.group].filter(Boolean).join(' · ');
 return `<div class="tuning tone-${tone}"><div class="tuneBadge">${icon}</div><strong>${e(c.name)}</strong><small>${e(sub)}</small><div class="tuneTrack"><i></i></div><span class="stateText">${e(caption)}…</span></div>`
}
function stampAudio(v){
 if(!v||v!==video||!isAudio(playing))return;
 const bar=$('#seekAudio');
 if(!bar||!Number.isFinite(v.duration)||!v.duration)return;
 if(!bar.matches(':active'))bar.value=String(v.currentTime/v.duration*1000);
 $('#audioAt').textContent=clockText(v.currentTime);
 $('#audioLength').textContent=clockText(v.duration)
}
function transport(playingNow){
 for(const b of $$('#player [data-a="toggle"]')){
  b.innerHTML=ic(playingNow?'Pause':'Play','filled');b.setAttribute('aria-label',playingNow?'Pause':'Play')
 }
 player.classList.toggle('paused',!playingNow)
}
function audioSurface(c){
 const song=c.media==='Music';
 const info=song?c.artist:placeName(c);
 const meta=[c.format,c.lang,c.codec,c.bitrate?c.bitrate+' kbps':''].filter(Boolean).join(' · ');
 const playButton=ib('toggle','','Play','Play or pause','mainPlay');
 const repeat=song?'<button id="repeatTrack" class="icon" data-a="repeat" aria-pressed="false" aria-label="Repeat track">'+ic('Repeat')+'</button>':'';
 const mute='<button id="muteAudio" class="icon" data-a="silence" aria-label="Mute or unmute">'+ic(prefs.startMuted?'VolumeX':'Volume2')+'</button>';
 return `<div class="soundDeck">
 <div class="screenbar row">${ib('mini','','ChevronDown','Minimise player')}<div class="grow">${song?'NOW PLAYING':'LIVE RADIO'}</div>${ib('stop','','X','Close player')}</div>
 <div class="stage"><audio preload="auto" playsinline></audio>
 <div class="recordView"><div class="recordBox">${sleeve(c,true)}</div><div class="soundInfo"><div class="row">
 <div class="grow"><h2>${e(c.name)}</h2><p class="cut">${e(info)}</p></div>${heart(c.id)}</div>
 ${song?'<input aria-label="Seek" id="seekAudio" type="range" min="0" max="1000" value="0"><div class="row spread"><small id="audioAt">0:00</small><small id="audioLength">0:00</small></div>':
 '<div class="airInfo"><span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><small class="cut">'+e(meta||'Live stream')+'</small></div>'}
 <div class="row deckButtons">${mute}${ib('zap','-1','SkipBack','Previous')}${playButton}${ib('zap','1','SkipForward','Next')}${ib('queue','','List','Play queue')}</div>
 <div class="row spread bottomSound">${ib('sleep','','Moon','Sleep timer')}${repeat}${c.page?launch(c.page,ic(providerIcon),'icon','Open provider'):''}</div>
 </div></div>
 <div id="status" class="buffering" role="status">${connecting(c,song?'Opening file':'Tuning in')}</div>
 </div>
 <div class="miniBar">${button('max','',sleeve(c)+'<span class="grow"><b class="cut">'+e(c.name)+'</b><small class="cut" id="miniInfo">'+e(info)+'</small></span>','grow','Open '+c.name)}${playButton}${ib('zap','1','SkipForward','Next')}${ib('stop','','X','Close mini-player')}</div></div>`
}
function showQueue(){
 const list=fromIds(queue);
 const at=Math.max(0,queue.indexOf(playing.id)),start=Math.max(0,at-3);
 const html=list.slice(start,start+75).map(c=>button('queued',c.id,sleeve(c)+'<span class="grow cut">'+e(c.name)+'</span>'+ic(playing.id===c.id?'AudioLines':'Play'),'optionRow '+(playing.id===c.id?'accent':''))).join('');
 show('Play queue','<small>'+fmt(at+1)+' of '+fmt(list.length)+'</small>'+html)
}
function navigation(compact=false){
 const options=compact?[['Home','House'],['Live TV','Tv'],['Watch','Clapperboard'],['Radio','Radio'],['Music','Music']]:
  [['Home','House'],['Live TV','Tv'],['Movies','Clapperboard'],['TV Shows','TvMinimalPlay'],['Radio','Radio'],['Music','Music'],['My list','Heart']];
 return options.map(([t,n])=>button('nav',t==='Watch'?'Movies':t,ic(n)+t,'nav '+(t===tab||t==='Watch'&&movieTab(tab)?'selected':''))).join('')
}
function animatePage(){
 if(!prefs.reduceMotion&&typeof main.animate==='function'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
  main.animate([{opacity:.28,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:245,easing:'cubic-bezier(.2,.8,.2,1)'})
 }
}
function dismissTuning(status,v){
 if(v!==video||status.hidden)return;
 if(prefs.reduceMotion||!status.animate||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){status.hidden=true;return}
 if(status.fade)return;
 const fade=status.fade=status.animate([{opacity:1},{opacity:0}],{duration:250,easing:'ease-out'});
 fade.onfinish=()=>{if(v===video&&status.fade===fade){status.hidden=true;status.fade=null}}
}
function restoreTuning(status){
 status.fade?.cancel();status.fade=null;status.hidden=false
}
