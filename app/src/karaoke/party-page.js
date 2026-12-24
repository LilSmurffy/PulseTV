// The page a guest's phone opens. It is self-contained and talks only to the host.
export const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PulseTV party</title>
<style>:root{color-scheme:dark}body{margin:0;background:#0D1017;color:#F6F7FA;font:16px/1.45 system-ui,sans-serif;padding:20px;max-width:520px;margin:auto}h1{font-size:26px}input,button{font:inherit;border-radius:12px;border:1px solid #38425a;background:#191F2B;color:inherit;padding:12px;min-height:48px}input{width:100%;box-sizing:border-box;margin:8px 0}button{background:#65E1BF;color:#0D1017;font-weight:700;border:0}ul{list-style:none;padding:0}li{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid #232b3b}small{color:#A9B2C5;display:block}</style>
<h1>Join the party</h1><div id="a"></div>
<script>
const a=document.getElementById('a'),token=location.hash.slice(1);let guest;try{guest=sessionStorage.g}catch{}
if(!guest){guest=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>'abcdefghijklmnopqrstuvwxyz0123456789'[b%36]).join('');try{sessionStorage.g=guest}catch{}}
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const call=async(path,body)=>{const r=await fetch(path,{method:body?'POST':'GET',headers:{'X-Party':token,'X-Guest':guest,...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});const d=await r.json();if(!r.ok)throw d.error;return d};
const words={expired:'This party has ended.',pairing:'Scan the code on the host screen again.',refused:'The host declined this phone.',full:'The party is full.',limit:'You already have five songs waiting.'};
const fail=e=>a.replaceChildren(el('p',{textContent:words[e]||'Could not reach the host. Stay on the same Wi-Fi.'}));
let find='';
function join(){const n=el('input',{placeholder:'Your name',maxLength:24,autofocus:true});a.replaceChildren(n,el('button',{textContent:'Ask to join',onclick:async()=>{try{if(n.value.trim()){await call('/api/join',{name:n.value});poll()}}catch(e){fail(e)}}}))}
async function poll(){let d;try{d=await call('/api/state')}catch(e){if(e==='join')return join();return fail(e)}
if(d.state==='waiting'){a.replaceChildren(el('p',{textContent:'Waiting for the host to let you in…'}));return setTimeout(poll,1500)}
if(d.state==='refused')return fail('refused');draw(d);setTimeout(()=>document.activeElement.tagName==='INPUT'?setTimeout(poll,4000):poll(),4000)}
function draw(d){const list=el('ul'),show=()=>list.replaceChildren(...d.songs.filter(s=>(s.title+s.artist).toLowerCase().includes(find.toLowerCase())).slice(0,80).map(s=>el('li',{},el('span',{},s.title,el('small',{textContent:s.artist})),el('button',{textContent:'Sing',onclick:async e=>{e.target.disabled=true;try{await call('/api/add',{song:s.id});poll()}catch(x){alert(words[x]||'Try again')}}}))));
const i=el('input',{placeholder:'Find a song',value:find,oninput:()=>{find=i.value;show()}});show();
a.replaceChildren(el('h2',{textContent:'Up next'}),el('ul',{},...(d.queue.length?d.queue:[{title:'Nobody yet',singer:''}]).map(q=>el('li',{},el('span',{},q.title,el('small',{textContent:q.singer}))))),el('h2',{textContent:'Songs'}),i,list)}
poll();
</script></html>`;
