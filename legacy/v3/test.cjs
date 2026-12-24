// Offline functional tests. Node.js 20+ with xml-js for XML fixtures.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const xml=require("xml-js");
const path=require("node:path");
assert.equal(require('./assets/hls.min.js').version,'1.6.13');
const nodes=new Map();
function el(k){
 if(!nodes.has(k))nodes.set(k,{innerHTML:'',classList:{add(){},remove(){},contains(){return false},toggle(){}},hidden:true,value:'',isConnected:true,open:false,showModal(){this.open=true},close(){this.open=false},setAttribute(){},scrollIntoView(){},focus(){},play(){return Promise.resolve()},pause(){},load(){},removeAttribute(){}})
 return nodes.get(k)
}
const storage=new Map();
const document={querySelector:el,querySelectorAll:()=>[],addEventListener(){}};
class DOMParser{
 parseFromString(s){
  let root=xml.xml2js(s,{compact:false}).elements.find(o=>o.name==='tv');
  const tags=name=>root.elements.filter(a=>a.name===name).map(a=>({id:a.attributes.id,getAttribute:k=>a.attributes[k],querySelector:n=>({textContent:a.elements.find(q=>q.name===n)?.elements[0]?.text})}));
  return {documentElement:{localName:root.name},querySelector:()=>null,querySelectorAll:()=>tags('channel'),getElementsByTagName:tags}
 }
}
const sandbox={document,Blob,assert,console,URL,TextDecoder,DOMParser,AbortController,location:{href:'file:///android_asset/index.html'},scrollTo(){},setInterval(){},setTimeout(){},clearTimeout(){},localStorage:{getItem:k=>storage.get(k),setItem:(k,x)=>storage.set(k,x)}};
sandbox.self=sandbox.window=sandbox;
sandbox.navigator={userAgent:'Pulse TV test'};
sandbox.TextEncoder=TextEncoder;
const scope=vm.createContext(sandbox);
const run=src=>vm.runInContext(src,scope,{timeout:15000});
if(process.argv[2]){
 const html=fs.readFileSync(process.argv[2],"utf8");
 const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g));
 assert.equal(scripts.length,14);
 assert.equal(scripts[1][1],fs.readFileSync(path.join(__dirname,'assets/hls.min.js'),'utf8'));
 for(const s of scripts)run(s[1]);
}else for(const f of ['hls.min','icons','data','stations','directory','guide','browse','availability','studio','media-data','collection','listening','app'])run(fs.readFileSync(path.join(__dirname,'assets',f+'.js'),'utf8'));
run(String.raw`
assert.equal(Hls.version,'1.6.13');assert.equal(Hls.isSupported(),false);
assert.equal(stations.length,25);
assert.equal(new Set(channels.map(c=>c.id)).size,channels.length)
assert.equal(stations.filter(c=>c.url).length,10)
assert.ok(channels.every(c=>safeUrl(c.url||c.page)));
assert.match(main.innerHTML,/Quick tune/);
assert.match(main.innerHTML,/World TV/);assert.match(main.innerHTML,/8,349/);
assert.equal(catalogue.length,8349);assert.equal(new Set(catalogue.map(c=>c.url)).size,8349);
assert.equal(new Set(catalogue.flatMap(c=>c.genres)).size,30);
assert.ok(catalogue.every(c=>c.url.startsWith('https://')&&/\.m3u8$/i.test(new URL(c.url).pathname)));
assert.equal(catalogue.filter(c=>c.genres.length>1).length,458);
assert.ok(!main.innerHTML.includes('target="_blank"'));
assert.ok(!$('#hero').innerHTML.includes('target="_blank"'));
assert.match($('#hero').innerHTML,/Love Nature/);assert.equal(picks().length,13);
const sample='#EXTM3U\n#EXTINF:-1 tvg-id="Channel.my@HD" group-title="News",Station (720p)\nhttps://example.org/1.m3u8\n';
const testRows=directoryRows(sample+sample.replace('News','Weather')+sample.replace('https://','http://')+sample.replace('1.m3u8','2.m3u8?token=private')+sample.replace('https://','#EXTVLCOPT:http-referrer=https://example.com\nhttps://').replace('1.m3u8','3.m3u8')+sample.replace('1.m3u8','4.mpd')+sample.replace('example.org','127.0.0.1')+sample.replace('example.org','username:password@example.org'));
assert.equal(testRows.length,1);assert.equal(testRows[0][2].join(),'News,Weather');assert.equal(directoryEntries(testRows)[0].country,'Malaysia');
press('categories');assert.ok(modal.open);assert.match($('#option-list').innerHTML,/Weather/);
press('choose','Weather');assert.equal(filter,'IPTV-org');assert.ok(matched.length>1&&matched.every(c=>c.genres.includes('Weather')));
press('sort');assert.equal(sortMode,'name');assert.ok(matched[0].name.localeCompare(matched.at(-1).name)<=0);
press('sort');assert.equal(sortMode,'country');press('sort');assert.equal(sortMode,'default');
for(const group of new Set(catalogue.flatMap(c=>c.genres))){
 genreFilter=group;results();assert.ok(matched.length>0,group);
 assert.ok(matched.every(c=>c.genres.includes(group)));
 assert.equal(matched.length,catalogue.filter(c=>c.genres.includes(group)).length,group)
}
press('world','Movies');assert.ok(matched.length>60);press('more');assert.equal(limit,120);
press('options','country');assert.match($('#option-list').innerHTML,/Malaysia/);
press('choose','MY');assert.ok(matched.some(c=>c.id==='maah'));
press('chip','IPTV-org');assert.equal(matched.length,8349);assert.equal(genreFilter,'');assert.equal(countryFilter,'');
press('options','country');press('choose','MY');assert.equal(matched.length,2);assert.ok(matched.every(c=>c.code==='MY'));
const myIDs=matched.map(c=>c.id);
press('play',myIDs[0]);assert.equal(playing.id,myIDs[0]);assert.equal(queue.length,2);assert.equal(video.src,matched[0].url);
press('zap','1');assert.equal(playing.id,myIDs[1]);press('zap','1');assert.equal(playing.id,myIDs[0]);press('zap','-1');assert.equal(playing.id,myIDs[1]);
const stale=video.onerror;press('stop');stale();assert.ok(!playing);assert.equal(location.href,'file:///android_asset/index.html');
press('filter','Malaysia');assert.ok(matched.length>18&&matched.every(c=>c.code==='MY'));assert.ok(matched.some(c=>c.id==='tv3'));
press('filter','Sports');assert.ok(matched.some(c=>c.id==='sukan'));assert.ok(matched.every(c=>c.genres.includes('Sports')));
press('world','Music');assert.ok(matched.length>60);
press('chip','Providers');assert.ok(matched.length>0&&matched.every(c=>!c.url));assert.doesNotMatch($('#results').innerHTML,/target="_blank"/);
press('nav','Home');
press('nextSlide');assert.match($('#hero').innerHTML,/FIFA/);assert.ok(main.innerHTML.includes('data-v="sukan"'));
press('nextSlide');assert.match($('#hero').innerHTML,/DW English/);
press('fav','tv3');assert.ok(isFav('tv3'));
navigate('My list');assert.match(main.innerHTML,/Open TV3 on Tonton/);
navigate('Live TV');query='sukan';results();assert.match($('#results').innerHTML,/Sukan RTM/);assert.doesNotMatch($('#results').innerHTML,/TV3/);
query='';filter='In-app';results();assert.doesNotMatch($('#results').innerHTML,/Tonton/);
assert.notEqual(normal('新闻'),normal('电影'));
assert.equal(normal('TV-1.my@HD'),'tv1');
assert.equal(xmlTime('20261223110000 +0800'),Date.UTC(2026,11,23,3));
assert.equal(tm(Date.UTC(2026,11,23,3)),'11:00');
assert.equal(xmlTime('20261223000000 -0500'),Date.UTC(2026,11,23,5));
const cases='#EXTM3U\n#EXTINF:-1 tvg-id="ser" group-title="Movies, Drama",Sample One\nhttps://example.org/live.m3u8\nhttps://example.org/live.m3u8\nhttp://example.org/a\njavascript:alert(1)\n#EXTINF:-1,<img src=x>\nhttps://example.org/file.mp4';
const parsed=parseList(cases);
assert.equal(parsed.skipped,3);assert.equal(parsed.items.length,2);
assert.equal(parsed.items[0].group,'Movies, Drama');assert.equal(parsed.items[0].tvg,'ser')
assert.equal(parsed.items[0].name,'Sample One');assert.doesNotMatch(channelRow(parsed.items[1],true),/<img/)
assert.equal(safeUrl('javascript:alert(0)'),'');assert.equal(safeUrl('https://user:pwd@host/v'),'');
assert.throws(()=>parseList('#EXT-X-STREAM-INF:BANDWIDTH=1000\nhttps://example.org/video.m3u8'));
assert.equal(parseList('#EXT-X-TARGETDURATION:3\nfile.ts','https://example.org/a.m3u8').items.length,1)
assert.equal(parseList('#EXTINF:-1,Movie\nv.mp4','https://example.org/a.m3u').items[0].url,'https://example.org/v.mp4')
profile();assert.ok(modal.open);sourceDialog('list','text');$('#input').value=cases;addSource();
assert.equal(custom.length,2);assert.equal(tab,'Live TV');assert.equal(filter,'Imported');assert.ok(get('custom',[]).length===2);
const dateStamp=n=>new Date(Date.now()+n*60000).toISOString().slice(0,19).replace(/\D/g,'')+' +0000';
const xmltv='<tv><channel id="111"><display-name>Sukan RTM</display-name></channel><programme channel="111" start="'+dateStamp(-10)+'" stop="'+dateStamp(10)+'"><title>Current match</title></programme><programme channel="111" start="'+dateStamp(10)+'" stop="'+dateStamp(35)+'"><title>Final match</title></programme><programme channel="ser" start="'+dateStamp(-20)+'" stop="'+dateStamp(30)+'"><title>Playlist test</title></programme></tv>';
saveGuide(xmltv);navigate('TV guide');assert.match(main.innerHTML,/Current match/);
assert.equal(current(byId('sukan')).title,'Current match');assert.equal(current(custom[0]).title,'Playlist test');
schedule('sukan');assert.match(modal.innerHTML,/Final match/);press('remind','sukan:'+epg.sukan[1].start);assert.equal(reminders.length,1);closeDialog();
press('test');assert.equal(playing.id,'test');assert.ok(video.src.includes('stereo.mp4')||video.src.startsWith('data:video/mp4'));
press('mini');assert.equal(player.className,'mini');press('max');assert.equal(player.className,'big');press('stop');assert.ok(!playing);
press('play',custom[0].id);assert.equal(playing.name,'Sample One');press('zap','1');assert.equal(playing.name,'<img src=x>');stop();
removeChannels(new Set(custom.map(c=>c.id)));assert.equal(custom.length,0);

// Simulate an inline HLS failure followed by a failed video element. The only
// Android destination for a direct stream must be the app's own player.
globalThis.Hls=class MockHls{
 static Events={ERROR:'fatal',MANIFEST_PARSED:'ready'};
 static isSupported(){return true}
 constructor(){this.handlers={}}
 on(k,fn){this.handlers[k]=fn}
 loadSource(url){this.url=url}
 attachMedia(v){this.media=v}
 destroy(){this.destroyed=true}
};
player.classList.contains=k=>player.className===k;
press('world','News');const first=matched[0],second=matched[1];
press('play',first.id);const oldHls=hls;assert.equal(oldHls.url,first.url);
press('zap','1');assert.equal(playing.id,second.id);assert.ok(oldHls.destroyed);
oldHls.handlers.fatal('',{fatal:true});assert.equal(playing.id,second.id);
const engine=hls;engine.handlers.fatal('',{fatal:true});assert.ok(engine.destroyed);
assert.equal(video.src,second.url);assert.equal(hls,null);video.onerror();
assert.equal(location.href,'pulsetv://play?url='+encodeURIComponent(second.url));assert.ok(!playing);
location.href='file:///android_asset/index.html';press('play',first.id);press('mini');
hls.handlers.fatal('',{fatal:true});video.onerror();assert.equal(location.href,'file:///android_asset/index.html');
assert.match($('#status').innerHTML,/Retry/);stop();
const testedUrl=first.url;
prefs.native=true;press('play',first.id);assert.equal(location.href,'pulsetv://play?url='+encodeURIComponent(testedUrl));
location.href='file:///android_asset/index.html';prefs.native=false;
assert.equal(directoryUrl,'https://iptv-org.github.io/iptv/index.category.m3u');
assert.equal(availability(first),'failed');assert.equal(visibleChannel(first),false);
press('resetChecks');assert.equal(visibleChannel(first),true);
press('settings');assert.equal(tab,'Settings');assert.match(main.innerHTML,/Daylight/);
for(const id of Object.keys(themes)){press('theme',id);assert.equal(get('prefs',{}).theme,id)}
press('theme','lagoon');press('pref','availableOnly');assert.equal(get('prefs',{}).availableOnly,true);
navigate('Live TV');assert.equal(matched.length,0);
const sampleMotion={paused:false,ended:false,readyState:3,currentTime:124,videoWidth:640,videoHeight:360};
const detector=observePlayback(sampleMotion,first);
assert.ok(!detector());sampleMotion.currentTime=124.15;assert.ok(!detector());
sampleMotion.currentTime=125;assert.ok(detector());
sampleMotion.paused=true;sampleMotion.currentTime=126;assert.ok(!detector());
report(first,'yes');results();assert.equal(matched.length,1);assert.equal(matched[0],first);
assert.ok(!verified({...first,checkKey:'',url:'https://example.org/different.m3u8'}));
reports[reportKey(first)].at-=freshFor+1;results();assert.equal(matched.length,0);
press('allAgain');press('resetChecks');assert.ok(!prefs.availableOnly);
assert.ok(!checkable(byId('tv3'))&&!checkable(byId('traxx'))&&checkable(byId('tvs')));
markUpdates([first],[[first.tvg,first.name,first.genres,first.url],[second.tvg,second.name,second.genres,second.url]]);
press('chip','New');assert.equal(matched.length,1);assert.equal(matched[0],second);
press('chip','All');
console.log('PASS: theme and preference persistence, verified-only results, failed and expired checks, new channels, motion detection.');
console.log('PASS: 8,349 streams, 30 categories, search, filters, favourites, Malaysian time, M3U, XMLTV, reminders, mini-player, filtered channel changes, in-app fallback and removal.');
`);


// 3.0 personal library and tuner tests. All playback is simulated.
run(String.raw`
assert.ok(tunes.length===1046);assert.equal(new Set(tunes.map(c=>c.code)).size,121);
assert.ok(tunes.every(c=>regionIndex.has(c.code)&&safeUrl(c.url)&&byId(c.id)===c));
assert.equal(new Set(tunes.map(c=>c.id)).size,tunes.length);
assert.equal(storefront.filter(c=>c.group==='Movies').length,94);
assert.equal(storefront.filter(c=>c.group==='TV Shows').length,100);
assert.ok(storefront.every(c=>c.page.startsWith('https://itunes.apple.com/')&&c.picture.startsWith('https://is')&&!c.url));
assert.equal(screenSet('Movies').length,441);
assert.equal(screenSet('TV Shows').length,401);
press('nav','Radio');assert.equal(selectionAudio.length,tunes.length);
press('place','region|Europe');assert.ok(selectionAudio.length&&selectionAudio.every(c=>regionIndex.get(c.code)==='Europe'));
press('place','code|GB');assert.ok(selectionAudio.length&&selectionAudio.every(c=>c.code==='GB'));
press('localRadio');assert.equal(selectionAudio.length,5);
press('place','area|Selangor');assert.equal(selectionAudio[0].name,'BFM 89.9');assert.equal(selectionAudio.length,1);
press('clearRadio');assert.equal(fm.code,'');assert.equal(fm.area,'');
$('#fmSearch').oninput({target:{value:'BFM Selangor'}});assert.equal(selectionAudio.length,1);
const fmSample=selectionAudio[0];press('fav',fmSample.id);press('clearRadio');press('fmType','Saved');
assert.equal(selectionAudio.length,1);press('fmType','All');press('localRadio');
press('tune',fmSample.id);assert.equal(queue.length,5);assert.equal(playing,fmSample);
assert.match(player.innerHTML,/Tuning in/);assert.match(player.innerHTML,/soundDeck/);assert.match(player.innerHTML,/Play queue/);
video.onplaying();assert.equal($('#status').hidden,true);
video.onwaiting();assert.match($('#status').innerHTML,/Buffering/);assert.equal($('#status').hidden,false);
video.onplaying();press('mini');press('zap','1');assert.notEqual(playing.id,fmSample.id);assert.equal(player.className,'mini');
press('queue');assert.match(modal.innerHTML,/Play queue/);press('close');press('stop');
press('fav',fmSample.id);press('clearRadio');
press('nav','Movies');assert.equal(selectionScreen.length,441);
const movie=storefront[0];press('titleInfo',movie.id);assert.match(modal.innerHTML,/Apple TV/);press('bookmark',movie.id);press('close');
press('screenType','Watchlist');assert.ok($('#screenBody').innerHTML.includes(movie.name));
press('nav','My list');press('list','Watchlist');assert.ok(main.innerHTML.includes(movie.name));
press('bookmark',movie.id);press('close');
prefs.posterArt=false;assert.doesNotMatch(storeCard(movie),/<img/);prefs.posterArt=true;
press('nav','TV Shows');press('screenType','Live channels');assert.equal(selectionScreen.length,401);
const showPick=selectionScreen[0];press('play',showPick.id);assert.equal(queue.length,401);
assert.match(player.innerHTML,/tuneBadge/);press('stop');
press('nav','Music');
const fileA=fileInfo(Object.assign(new Blob(['a'],{type:'audio/mp4'}),{name:'Jia - First.m4a',lastModified:1}),'Music');
const fileB=fileInfo(Object.assign(new Blob(['b'],{type:'audio/mp4'}),{name:'Jia - Second.m4a',lastModified:1}),'Music');
assert.equal(fileA.name,'First');assert.equal(fileA.artist,'Jia');
assert.equal(fileInfo({name:'bad.html',type:'text/html',size:2},'Music'),undefined);
attachFile(fileA);attachFile(fileB);attachFile(fileB);musicPage();assert.equal(selectionAudio.length,2);
press('newMix',fileA.id);$('#mixName').value='Test <mix>';press('saveMix','|'+fileA.id);
const mix=collections[0];press('member',mix.id+'|'+fileB.id);press('musicView',mix.id);
assert.equal(selectionAudio.length,2);assert.match(main.innerHTML,/Test &lt;mix&gt;/);
press('moveTrack','-1|'+fileB.id);assert.equal(selectionAudio[0].id,fileB.id);
press('playMix');assert.ok(video.src.startsWith('blob:'));assert.equal(playing.id,fileB.id);
press('repeat');assert.ok(video.loop);press('repeat');assert.ok(!video.loop);video.onended();assert.equal(playing.id,fileA.id);
press('stop');assert.equal(objectUrl,'');press('confirmMix',mix.id);assert.equal(collections.length,0);
const vid=fileInfo(Object.assign(new Blob(['v'],{type:'video/mp4'}),{name:'Episode 2.mp4',lastModified:3}),'TV Shows');
attachFile(vid);press('nav','TV Shows');press('screenType','My videos');
press('play',vid.id);video.duration=100;video.currentTime=51;press('stop');assert.equal(positions[vid.id].current,51);
press('play',vid.id);video.currentTime=0;video.onloadedmetadata();assert.equal(video.currentTime,51);
video.currentTime=100;video.onended();press('stop');assert.ok(!positions[vid.id]);
press('nav','Home');press('organise');press('moveShelf','1|quick');assert.equal(get('shelves',[])[1],'quick');
press('hideShelf','quick');assert.doesNotMatch(main.innerHTML,/Quick tune/);press('defaultShelves');press('close');assert.match(main.innerHTML,/Quick tune/);
navigate('Live TV');
console.log('PASS: station identity, area search, saved stations, tuning and errors, audio queue, movies and TV, watchlist, file validation, playlists, resume, Home order.');
`);


// Test the actual refresh path with an in-memory playlist and an unavailable cache.
run(String.raw`
(async()=>{
 const oldList=catalogue;
 const keepCreate=document.createElement,keepBody=document.body;
 let released=false;
 document.body={appendChild(){}};
 document.createElement=()=>({setAttribute(){},canPlayType(){return 'probably'},paused:false,readyState:4,currentTime:40,videoWidth:1280,videoHeight:720,
  play(){this.onplaying();this.currentTime+=1;this.ontimeupdate();return Promise.resolve()},pause(){},removeAttribute(){},load(){},remove(){released=true}});
 assert.equal(await testChannel(byId('tvs'),{}),'yes');assert.ok(released);
 press('chip','Malaysia');await checkBatch();assert.ok(prefs.availableOnly&&matched.length>0&&matched.every(verified));
 assert.ok(!batch);press('allAgain');press('resetChecks');press('chip','Picks');assert.ok(matched.length>=6&&matched.every(checkable));
 press('chip','All');document.createElement=keepCreate;document.body=keepBody;
 console.log('PASS: actual batch path with simulated video motion and release, automatic verified-only view and news picks.');
 const seenRequests=[];
 fetchText=async url=>{seenRequests.push(url);return '#EXTM3U\n'};
 await refreshDirectory();
 assert.equal(catalogue,oldList);assert.match(dirStatus,/failed/);
 assert.equal(seenRequests.join(),[directoryUrl,directoryMirror].join());
 const fixture='#EXTM3U\n'+embeddedRows.map(([id,name,genres,url])=>'#EXTINF:-1 tvg-id="'+id+'" group-title="'+genres.join(';')+'",'+name+'\n'+url).join('\n');
 fetchText=async url=>{if(url===directoryUrl)throw Error('offline');return fixture};
 await refreshDirectory();
 assert.ok(lastRefresh>0);assert.equal(catalogue.length,8349);assert.equal(refreshing,false);
 assert.ok(dirStatus.startsWith('Updated '));assert.ok(!oldList.some((c,i)=>c.id!==catalogue[i].id));
 let refreshed=false;refreshDirectory=()=>{refreshed=true};
 sourceDialog('list','url');$('#input').value=directoryUrl;$('[data-a="submit"]').disabled=false;await addSource();
 assert.ok(refreshed);assert.equal(filter,'IPTV-org');assert.equal(custom.length,0);assert.equal(matched.length,8349);
 console.log('PASS: built-in URL recognition, fallback mirror, valid refresh, stable IDs and retention of existing channels on update failure.');
})()
`).catch(err=>{console.error(err);process.exitCode=1});

run(`{
 stop();custom=[];rebuild();
 const tv1=stations.find(c=>c.id==='tv1');
 assert.ok(openLink(tv1,'x','').includes('<button'));
 play(tv1);assert.equal(playing,null);
 custom=[{id:'mine',name:'TV1 HD',url:'https://example.com/a.m3u8',custom:true,group:'News',source:'Mine'}];rebuild();
 play(tv1);assert.equal(playing.id,'mine');
 assert.match(failureReason({response:{code:403}})[0],/403/);
 stop();custom=[];rebuild();
}`);
console.log('PASS: provider choice, matching playlist entry, failure reasons.');
