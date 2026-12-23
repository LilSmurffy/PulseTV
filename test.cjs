// Offline functional tests. Node.js 20+ with xml-js for XML fixtures.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const xml=require("xml-js");
const path=require("node:path");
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
const sandbox={document,assert,console,URL,TextDecoder,DOMParser,AbortController,location:{href:'file:///android_asset/index.html'},scrollTo(){},setInterval(){},setTimeout(){},clearTimeout(){},localStorage:{getItem:k=>storage.get(k),setItem:(k,x)=>storage.set(k,x)}};
const scope=vm.createContext(sandbox);
const run=src=>vm.runInContext(src,scope,{timeout:3000});
if(process.argv[2]){
 const html=fs.readFileSync(process.argv[2],"utf8");
 const scripts=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g));
 assert.equal(scripts.length,4);
 for(const s of scripts)run(s[1]);
}else for(const f of ['icons','data','guide','app'])run(fs.readFileSync(path.join(__dirname,'assets',f+'.js'),'utf8'));
run(String.raw`
assert.equal(channels.length,25);
assert.equal(new Set(channels.map(c=>c.id)).size,25)
assert.equal(channels.filter(c=>c.url).length,10)
assert.ok(channels.every(c=>safeUrl(c.url||c.page)));
assert.match(main.innerHTML,/Quick tune/);
assert.match($('#hero').innerHTML,/Sukan RTM/);
press('nextSlide');assert.match($('#hero').innerHTML,/TV3/);
press('fav','tv3');assert.ok(isFav('tv3'));
navigate('My list');assert.match(main.innerHTML,/Open TV3 on Tonton/);
navigate('Live TV');query='sukan';results();assert.match($('#results').innerHTML,/Sukan RTM/);assert.doesNotMatch($('#results').innerHTML,/TV3/);
query='';filter='In-app';results();assert.doesNotMatch($('#results').innerHTML,/Tonton/);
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
console.log('PASS: catalogue, home, search, favourites, Malaysian time, input validation, M3U import, XMLTV matching, reminders, player state, channel changes, removal.');
`);
