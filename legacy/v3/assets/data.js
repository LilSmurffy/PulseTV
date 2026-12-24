'use strict';
const rtm='https://rtmklik.rtm.gov.my/live/',tonton='https://browse.tonton.com.my/live/';
const stations=[
  // Short ID, name, genre, source, spoken language, MYTV number, provider page, direct HTTPS media.
  ['tv3','TV3','Entertainment','Tonton','Bahasa Melayu','103',tonton+'tv3'],
  ['tv1','TV1','News','RTMKlik','Bahasa Melayu','101',rtm+'tv1'],
  ['tv2','TV2','Entertainment','RTMKlik','Multilingual','102',rtm+'tv2'],
  ['sukan','Sukan RTM','Sports','RTMKlik','Bahasa Melayu','111',rtm+'sukanrtm'],
  ['awani','Astro Awani','News','Astro Awani','Bahasa Melayu','', 'https://www.astroawani.com/video-terkini'],
  ['8tv','8TV','Entertainment','Tonton','Mandarin','108',tonton+'8tv'],
  ['tvs','TVS','Discovery','Sarawak Media Group','Multilingual','122','https://www.tvstv.my/','https://stream2.smg.my/live/tvs_1080p2628kbs/index.m3u8'],
  ['tv9','TV9','Entertainment','Tonton','Bahasa Melayu','109',tonton+'tv9'],
  ['bernama','Bernama TV','News','Bernama','Multilingual','121','https://www.bernama.com/tv/'],
  ['okey','TV Okey','Discovery','RTMKlik','Multilingual','110',rtm+'tvokey'],
  ['brtm','Berita RTM','News','RTMKlik','Bahasa Melayu','123',rtm+'beritartm'],
  ['tv6','TV6','Entertainment','RTMKlik','Bahasa Melayu','113',rtm+'tv6'],
  ['ntv','NTV7','Discovery','Tonton','Multilingual','107',tonton+'ntv7'],
  ['hijrah','TV AlHijrah','Discovery','AlHijrah','Bahasa Melayu','114','https://tvalhijrah.com/','https://172048-castr.akamaized.net/61e0e9a88ecf869e0a595bfa/live_feb292e0f94c11edbc052354c95d3ff1/index.m3u8'],
  ['awesome','Awesome TV','Entertainment','Awesome TV','Bahasa Melayu','112','https://awesometv.my/','https://222861.global.ssl.fastly.net/6698cc14fa04165068a80345/live_e5f0c8504d8b11efbacf2feeebc6c76f/index.m3u8'],
  ['maah','Maah TV','Discovery','Maah TV','Bahasa Melayu','','','https://hls.maahtv.live/hls/stream.m3u8'],
  ['dw','DW English','News','Deutsche Welle','English','','https://www.dw.com/en/live-tv/channel-english','https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8'],
  ['france','France 24','News','France 24','English','','https://www.france24.com/en/live','https://live.france24.com/hls/live/2037218-b/F24_EN_HI_HLS/master_2300.m3u8'],
  ['aje','Al Jazeera','News','Al Jazeera','English','','https://www.aljazeera.com/video/live/'],
  ['nasa','NASA+','Discovery','NASA','English','','https://plus.nasa.gov/'],
  ['sport','FIFA+','Sports','FIFA','Multilingual','','https://www.plus.fifa.com/'],
  ['nasional','Nasional FM','Radio','RTM','Bahasa Melayu','701','https://nasionalfm.rtm.gov.my/','https://playerservices.streamtheworld.com/api/livestream-redirect/NASIONAL_FMAAC.aac'],
  ['traxx','Traxx FM','Radio','RTM','English','702','https://traxxfm.rtm.gov.my/','https://playerservices.streamtheworld.com/api/livestream-redirect/TRAXX_FMAAC.aac'],
  ['ai','Ai FM','Radio','RTM','Mandarin','704','https://aifm.rtm.gov.my/','https://playerservices.streamtheworld.com/api/livestream-redirect/AI_FMAAC.aac'],
  ['minnal','Minnal FM','Radio','RTM','Tamil','703','https://minnalfm.rtm.gov.my/','https://playerservices.streamtheworld.com/api/livestream-redirect/MINNAL_FMAAC.aac']
].map(([id,name,group,source,lang,tvg,page,url])=>({id,name,group,source,lang,tvg,page,url}));
const featured=[['LoveNature.ca@HD','sarawak'],['FIFAPlus.uk@English','football'],['DW.de@English','city'],['BBCEarth.uk@US','jungle']];
const groups=[['Sports','football'],['News','city'],['Entertainment','drama'],['Discovery','jungle']];
const guideUrl='https://weareblahs.github.io/epg/mytv.xml';
const tZ='Asia/Kuala_Lumpur', fmTime=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:tZ}), fmDate=new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:tZ});
const tm=t=>fmTime.format(t), day=t=>fmDate.format(t);
const escapeText=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safeUrl(url,base){
  try { const u=new URL(url,base); if (u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<5000)return u.href } catch{}
  return '';
}
function keyFor(str){
  let a=17,b=7;
  for(let j=0;j<str.length;j++){a=Math.imul(a^str.charCodeAt(j),16777619); b=Math.imul(b+str.charCodeAt(j),31)}
  return 'u'+(a>>>0).toString(36)+(b>>>0).toString(36);
}
function entry(name,url,group,tvg){
  return {id:keyFor(url),name:(name.trim()||new URL(url).hostname).slice(0,100),url,group:(group.trim()||'Imported').slice(0,55),source:'My streams',lang:'',tvg:tvg.trim().slice(0,120),custom:true};
}
function parseList(text,base){
  if(/^\s*#EXT-X-(?:STREAM-INF|TARGETDURATION|MEDIA-SEQUENCE|PART:)/im.test(text)){
    if(base)return {items:[entry('',base,'Live','')],skipped:0};
    throw Error('This is an HLS video manifest. Add the original HTTPS link under Stream.');
  }
  const items=[], known=new Set(); let skipped=0, info='', group='';
  for(let row of text.split(/\r?\n/)){
    row=row.trim(); if(!row)continue;
    if(/^#EXTINF:/i.test(row)){info=row;continue}
    if(/^#EXTGRP:/i.test(row)){group=row.slice(8);continue}
    if(row.startsWith('#'))continue;
    const url=(info||/^https:\/\//i.test(row))&&safeUrl(row.split('|')[0],base);
    if(!url||known.has(url)||items.length>=3000||/\.mpd($|\?)/i.test(url)){skipped++}
    else{
      const prop=k=>(info.match(new RegExp(k+'\\s*=\\s*["\\x27]([^"\\x27]*)["\\x27]','i'))||[])[1]||'';
      const name=info.replace(/^(?:"[^"]*"|[^",])*,/,'');
      items.push(entry(name===info?prop('tvg-name'):name,url,prop('group-title')||group,prop('tvg-id')));
      known.add(url);
    }
    info=group='';
  }
  if(!items.length)throw Error('No supported streams found. Use an M3U list with HTTPS media URLs.');
  return {items,skipped};
}
function xmlTime(s){
  const m=/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?(?:\s*([+-])(\d\d)(\d\d))?/.exec(s||'');
  if(!m)return NaN;
  const offset=m[7]?(m[7]==='-'?-1:1)*(+m[8]*60+ +m[9]):0;
  return Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5]-offset,+(m[6]||0));
}
const normal=s=>(s||'').toLowerCase().replace(/@.*$|\(.*?\)/g,'').trim().replace(/\.my$/,'').replace(/[^\p{L}\p{N}]/gu,'');
function parseGuide(text,channels){
  if(/<!ENTITY/i.test(text))throw Error('Unsupported XML entities.');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.querySelector('parsererror')||doc.documentElement.localName!=='tv')throw Error('Choose a valid XMLTV schedule.');
  const names=new Map(),result={}, aliases=new Map(),now=Date.now();
  for(const c of channels){
    for(const n of [c.tvg,c.name])if(n){const k=normal(n); if(!k)continue; if(!names.has(k))names.set(k,new Set());names.get(k).add(c.id)}
  }
  for(const el of doc.querySelectorAll('channel[id]'))aliases.set(el.id,normal(el.querySelector('display-name')?.textContent));
  for(const el of doc.getElementsByTagName('programme')){
    const ref=el.getAttribute('channel'),ids=names.get(normal(ref))||names.get(aliases.get(ref));
    if(!ids)continue;
    const start=xmlTime(el.getAttribute('start')),stop=xmlTime(el.getAttribute('stop'));
    if(!(stop>now&&stop>start&&start<now+7*864e5))continue;
    const title=el.querySelector('title')?.textContent?.trim().slice(0,150);
    if(title)for(const id of ids)(result[id]??=[]).push({title,start,stop});
  }
  for(const a of Object.values(result))a.sort((a,b)=>a.start-b.start);
  if(!Object.keys(result).length)throw Error('No upcoming listings match your channels. Check the guide date and channel IDs.');
  return result;
}

