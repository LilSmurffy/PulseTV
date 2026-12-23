"""Generate the radio and Apple storefront indexes from public metadata only."""
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import urlopen, Request
import collections, json, re, sys, unicodedata

folder = Path(sys.argv[1]) if len(sys.argv)>1 else None

def index(filename,url):
    if folder:
        return json.loads((folder/filename).read_text(encoding='utf-8'))
    with urlopen(Request(url,headers={'User-Agent':'PulseTV/3.0 (LilSmurffy/PulseTV)'}),timeout=60) as r:
        return json.load(r)

def clean(value,length=90):
    return ' '.join((value or '').split())[:length].strip()

def media_url(raw):
    u=urlparse(raw)
    if (u.scheme!='https' or not u.hostname or u.username or u.password or u.query or u.fragment or len(raw)>320 or
        not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,15}',u.hostname) or u.hostname.endswith(('.local','.internal','.lan','.test','.example','.invalid')) or
        re.search(r'(\.m3u|\.pls|\.htm[l]?|\.php|\.asx|\.ogg\.m3u)$|token|password|signature|/auth/',raw,re.I)):
        return ''
    return raw

def stations():
    seen=set()
    counters=collections.Counter()
    rows=[]
    for category in ('news','talk','sports','info','weather'):
        query=urlencode(dict(tag='information' if category=='info' else category,hidebroken='true',order='clickcount',reverse='true',limit=5000))
        data=index(category+'.json','https://de1.api.radio-browser.info/json/stations/search?'+query)
        for r in data:
            code=r['countrycode'].upper()
            name=clean(r['name']).strip(' -')
            tags=r['tags'].lower()
            if not re.fullmatch('[A-Z]{2}',code) or not r.get('lastcheckok') or not name or any(q in name for q in '<>{}'): continue
            # Discover spoken formats. Never download tracks, samples or a station's audio here.
            if re.search(r'music|classic fm|musica|muzik|musik|rock|jazz|chanson|disco|dance|hits|top 40|k.pop|hip.hop|classical|electronic|metal|\bpop\b|r&b|songs|oldies|reggae|country,|ambient|alternative|bollywood|indie|karaoke|blues|hiphop|salsa|edm|adult contemporary|latin|easy listening|gospel|techno',tags+' '+name.lower()):continue
            if not re.search(r'news|sport|talk|spoken|bulletin|podcast|weather|traffic|information',tags):continue
            url=media_url(r.get('url','')) or media_url(r.get('url_resolved',''))
            if not url or url in seen:continue
            name=re.sub(r'\s*(?:[|\-]\s*)?(?:MP3|AAC|OGG|HLS)?\s*\d{2,3}\s*k(?:bps)?\s*$','',name,flags=re.I).strip(' -|')
            key=code+''.join(ch for ch in unicodedata.normalize('NFKC',name.lower()) if ch.isalnum())[:28]
            if key in seen or len(key)<4 or counters[code]>=55:continue
            seen.update((url,key))
            counters[code]+=1
            topic='Weather' if 'weather' in tags else 'Sports' if 'sport' in tags else 'News' if 'news' in tags else 'Talk' if 'talk' in tags else 'Information'
            rows.append([name,code,clean(r['state'],44),clean(r['language'],42).title(),topic,url,clean(r['codec'],9),r['bitrate'] if 0<r['bitrate']<=1024 else 0])
    assert len(rows)>250 and len(counters)>=40
    print(len(rows),'stations in',len(counters),'countries')
    return rows

def titles(kind):
    movie=kind=='Movies'
    path='my/rss/topmovies' if movie else 'us/rss/toptvseasons'
    data=index('mymovie.j' if movie else 'ustv.j','https://itunes.apple.com/'+path+'/limit=100/json')
    rows=[]
    for item in data['feed']['entry']:
        url=item['id']['label']
        img=item['im:image'][-1]['label']
        if not url.startswith('https://itunes.apple.com/') or not re.fullmatch(r'https://is\d+-ssl\.mzstatic\.com/image/[^"<> ]+',img):continue
        rows.append([clean(item['im:name']['label'],144),item['im:releaseDate']['label'][:4],clean(item['category']['attributes']['label']),clean(item['im:artist']['label']),url,img])
    print(len(rows),kind)
    assert len(rows)>12
    return rows

if __name__=='__main__':
    items={'radioIndex':stations(),'storeIndex':{kind:titles(kind) for kind in ('Movies','TV Shows')}}
    out="'use strict';\n"
    for key,value in items.items():
        data=json.dumps(value,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
        out+='const '+key+'='+data+';\n'
    Path('assets/media-data.js').write_text(out,encoding='utf-8')
