// Usage: node catalogue.cjs path/to/index.category.m3u
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
if(!process.argv[2])throw Error('Pass a local IPTV-org index.category.m3u file.');
const assets=path.join(__dirname,'assets');
const context=vm.createContext({URL,embeddedRows:[],stations:[],text:fs.readFileSync(process.argv[2],'utf8')});
vm.runInContext(fs.readFileSync(path.join(assets,'directory.js'),'utf8'),context);
const rows=vm.runInContext('directoryRows(text)',context);
if(rows.length<1000)throw Error('Unexpectedly short playlist');
const json=JSON.stringify(rows).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
fs.writeFileSync(path.join(assets,'stations.js'),'const embeddedRows='+json+';\n');
console.log(rows.length+' unique URLs, '+new Set(rows.flatMap(x=>x[2])).size+' categories');
