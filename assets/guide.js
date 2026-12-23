
function current(c){const n=Date.now();return epg[c.id]?.find(x=>x.start<=n&&x.stop>n)}
function upcoming(c){return (epg[c.id]||[]).filter(x=>x.stop>Date.now())}
function slot(p,now){
  if(!p)return '<span class="slot"><small>Unavailable</small></span>';
  const percent=Math.max(0,Math.min(100,(Date.now()-p.start)/(p.stop-p.start)*100));
  return `<span class="slot ${now?'now':''}"><small>${now?'Now':day(p.start)===day(Date.now())?'Next':day(p.start)} · ${tm(p.start)} – ${tm(p.stop)}</small><b class="cut">${e(p.title)}</b>${now?'<span class="progress"><i style="width:'+percent+'%"></i></span>':''}</span>`
}
function guide(){
  const available=channels.filter(c=>upcoming(c).length);
  const lineup=[...available,...channels.filter(c=>!c.directory&&!upcoming(c).length)];
  const act=`<div class="row">${ib('refresh','','RefreshCw','Get Malaysian schedule','circle')}${button('xml','',ic('FileUp')+'XMLTV','btn miniBtn')}</div>`;
  main.innerHTML=title('TV guide',day(Date.now())+' · '+tm(Date.now())+' MYT',act)+
  `<div class="row info wrap"><div class="grow"><p>${guideLoading?'Loading the Malaysian schedule…':guideError?e(guideError):available.length?available.length+' stations with listings. Choose a row for times and reminders.':'Get Malaysian listings or import your own XMLTV guide.'}</p></div>${guideLoading?'':button('refresh','','Load MY guide','link')}</div><div class="guide">${lineup.slice(0,limit).map(c=>{
    const p=current(c),next=upcoming(c).find(x=>x.start>Date.now());
    return `<div class="program">${openLink(c,`<span class="mini-logo">${logo(c)}</span><span class="grow cut">${e(c.name)}<small>${c.url?'In-app':e(c.source)+(android?' · In-app page':' ↗')}</small></span>`,'ch')}
    ${p||next?button('schedule',c.id,slot(p,true)+slot(next,false),'slots','Schedule for '+c.name):'<div class="no-data">No listings · '+e(c.group)+'</div>'}</div>`
  }).join('')}</div>${lineup.length>limit?button('more','','Show more','btn more'):''}`;
  if(!requested&&!available.length&&!guideError){requested=true;loadGuide()}
}
function programme(p,id,rem=false){
  const on=reminders.some(x=>x.id===id&&x.start===p.start);
  return `<section><div class="grow"><small>${rem?e(byId(id).name)+' · ':''}${day(p.start)} · ${tm(p.start)} – ${tm(p.stop)}</small><b>${e(p.title)}</b></div>${p.start>Date.now()?ib('remind',id+':'+p.start,on?'BellRing':'Bell',on?'Remove reminder':'Remind me',on?'accent':''):'<span class="present">Now</span>'}</section>`
}
function schedule(id){
  const c=byId(id);
  show(c.name,`<div class="row spread">${openLink(c,ic('Play','filled')+(c.url?'Watch':'Open '+e(c.source)),'btn primary')}${heart(id)}</div><p class="hint" style="margin-top:14px">Malaysia time · Reminders appear while Pulse is open.</p><div class="proglist">${upcoming(c).map(p=>programme(p,id)).join('')}</div>`);
}
function saveGuide(text){
  const fresh=parseGuide(text,channels);
  epg={...epg,...fresh};for(let key of Object.keys(epg))if(!byId(key)||!epg[key].some(p=>p.stop>Date.now()))delete epg[key];
  requested=true;guideError=set('guide',epg)?'':'Guide loaded for this session only. Device storage is full.';
}
async function loadGuide(){
  if(guideLoading)return;guideLoading=requested=true;guideError='';if(tab==='TV guide')guide();
  try{const text=await fetchText(guideUrl);saveGuide(text)}
  catch(err){guideError='Malaysian listings unavailable. Try again or import XMLTV.'}
  finally{guideLoading=false;if(tab==='TV guide')guide()}
}
async function readLimited(stream){
  const reader=stream.getReader(),parts=[],decoder=new TextDecoder();let size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>12582912){reader.cancel();throw Error('Choose a file under 12 MB.')}parts.push(decoder.decode(value,{stream:true}))}
  return parts.join('')+decoder.decode()
}
async function fetchText(url,controller=new AbortController()){
  const timer=setTimeout(()=>controller.abort(),17000);
  try{
    const r=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!r.ok||!r.body)throw Error();
    return await readLimited(r.body)
  }catch{throw Error('Could not load this URL. Check your connection, or download the file and import it using File.')}
  finally{clearTimeout(timer)}
}
function sourceDialog(type='list',method='url'){
  abortFetch?.abort();abortFetch=null;kind=type;mode=method;
  const isGuide=kind==='xml',single=kind==='stream';
  show('Add source',chips(['Playlist','Stream','TV guide'],isGuide?'TV guide':single?'Stream':'Playlist','source')+
    `<div class="stack"><p class="hint">${isGuide?'Match XMLTV listings using channel names or tvg-id. Times appear in MYT.':single?'Enter a direct HTTPS media URL, such as HLS (.m3u8), MP4 or an audio stream.':'Add up to 3,000 HTTPS streams from your M3U playlist. Duplicate links are skipped.'}</p>
    ${kind==='list'?button('filter','IPTV-org',ic('Globe')+'Browse built-in IPTV-org channels','btn'):''}
    ${single?'':`<div class="row">${[['url','Link','URL'],['file','FileUp','File'],['text','ClipboardPaste','Paste']].map(([m,n,t])=>button('method',m,ic(n)+t,'miniBtn btn '+(mode===m?'highlight':''))).join('')}</div>`}
    ${single?'<label class="field">Channel name<input id="channelName" placeholder="My channel" maxlength="100"></label>':''}
    ${mode==='url'?`<label class="field">HTTPS link<input type="url" id="input" autocapitalize="off" spellcheck="false" autocomplete="off" placeholder="https://example.com/${isGuide?'guide.xml':single?'live.m3u8':'list.m3u'}"></label>`:mode==='file'?`<label class="field">${isGuide?'XMLTV file':'M3U file'}<input id="input" type="file"></label>`:`<textarea id="input" aria-label="Source text" rows="6" placeholder="Paste ${isGuide?'XMLTV':'M3U'} text here" spellcheck="false"></textarea>`}
    ${single?'<label class="field">Category<input id="group" placeholder="Imported" maxlength="55"></label>':''}
    <small>Use sources you trust and have access to. Saved locally on this device.</small><div class="error" role="alert" id="error"></div>${button('submit','',single?'Save channel':isGuide?'Import guide':'Import playlist','btn primary')}</div>`)
}
async function addSource(){
  const input=$('#input'),value=input.value.trim(),submit=$('[data-a="submit"]');if(!input||submit.disabled)return;
  const old=submit.textContent,controller=abortFetch=new AbortController();submit.disabled=true;submit.textContent='Loading…';
  try{
    let text,base,items,skipped=0;
    if(mode==='url'){
      base=safeUrl(value);
      if(!base)throw Error('Enter a valid HTTPS link without embedded usernames or passwords.');
      if(kind==='list'&&[directoryUrl,directoryMirror].includes(base)){navigate('Live TV','IPTV-org');refreshDirectory();return}
      if(kind==='stream'||(kind==='list'&&/\.(mp4|aac|mp3|webm|m4v)($|\?)/i.test(base))){
        if(/\.mpd($|\?)/i.test(base))throw Error('DASH is unsupported. Use an HLS or MP4 source.');
        items=[entry($('#channelName')?.value||'',base,$('#group')?.value||'','')];
      }else text=await fetchText(base,controller);
    }else if(mode==='file'){
      const file=input.files[0];if(!file)throw Error('Select a file first.');
      text=await readLimited(file.stream())
    }else {if(!value)throw Error('Paste the source text first.');text=value}
    if(controller!==abortFetch)return;
    if(kind==='xml'){saveGuide(text);navigate('TV guide');toast('Guide loaded');return}
    if(!items)({items,skipped}=parseList(text,base));
    const urls=new Set(channels.map(c=>c.url));const fresh=items.filter(c=>!urls.has(c.url));
    skipped+=items.length-fresh.length;
    if(!fresh.length)throw Error('These channels are already in your library.');
    if(custom.length+fresh.length>3000)throw Error('The combined limit is 3,000 imported channels. Remove some imports first.');
    const update=[...fresh,...custom];if(!set('custom',update))throw Error('Storage is full. Use a smaller playlist.');
    custom=update;rebuild();navigate('Live TV','Imported');toast('Added '+fresh.length+(fresh.length===1?' channel':' channels')+(skipped?' · Skipped '+skipped:''));
  }catch(err){if(input.isConnected){$('#error').textContent=err.message;submit.disabled=false;submit.textContent=old}}
}
function removeChannels(ids){
  custom=custom.filter(c=>!ids.has(c.id));set('custom',custom);rebuild();
  fav=fav.filter(byId);recent=recent.filter(byId);reminders=reminders.filter(r=>byId(r.id));for(const id of ids)delete epg[id];
  set('fav',fav);set('recent',recent);set('reminders',reminders);set('guide',epg);
}

