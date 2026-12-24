"""Check the APK v2 RSA signature, ZIP alignment, resources and structural DEX invariants.
This is a local build check, not the Android runtime verifier.
"""
from pathlib import Path
import sys,zipfile,hashlib,zlib
from struct import unpack_from,pack
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding
apk=Path(sys.argv[1] if len(sys.argv)>1 else 'PulseTV.apk')
raw=apk.read_bytes()
def ui(b,i=0):return unpack_from('<I',b,i)[0]
def us(b,i=0):return unpack_from('<H',b,i)[0]
def uq(b,i=0):return unpack_from('<Q',b,i)[0]
def sequence(data):
    i=0
    while i<len(data):
        n=ui(data,i);i+=4
        assert n<=len(data)-i
        yield data[i:i+n]
        i+=n
    assert i==len(data)
cd=ui(raw,-6)
assert raw[-22:-18]==b'PK\x05\x06' and raw[cd:cd+4]==b'PK\x01\x02'
assert raw[cd-16:cd]==b'APK Sig Block 42'
size=uq(raw,cd-24)
start=cd-size-8
assert size==uq(raw,start) and uq(raw,start+8)==size-32
assert ui(raw,start+16)==0x7109871a
signers,=sequence(raw[start+20:cd-24]);signer,=sequence(signers)
signed,siglist,public=sequence(signer)
digests,certs,attrs=sequence(signed)
cert,=sequence(certs)
key=x509.load_der_x509_certificate(cert).public_key()
assert key.public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)==public
signature,=sequence(siglist);digest,=sequence(digests)
assert ui(signature)==ui(digest)==0x0103
sig,=sequence(signature[4:]);expected,=sequence(digest[4:])
key.verify(sig,signed,padding.PKCS1v15(),hashes.SHA256())
pieces=[]
for part in [raw[:start],raw[cd:-22],raw[-22:-6]+pack('<I',start)+raw[-2:]]:
    while part:
        data,part=part[:1<<20],part[1<<20:]
        pieces.append(hashlib.sha256(pack('<BI',165,len(data))+data).digest())
assert expected==hashlib.sha256(pack('<BI',90,len(pieces))+b''.join(pieces)).digest()
print('APK Signature Scheme v2 signature and digest pass')
def chunks(b):
    i=0
    while i<len(b):
        kind,hsize,size=unpack_from('<HHI',b,i)
        assert size%4==0 and 8<=hsize<=size<=len(b)-i
        yield kind,b[i:i+size]
        i+=size
    assert i==len(b)
def strs(p):
    assert us(p)==1 and us(p,2)==28
    i=ui(p,20)
    values=[]
    for j in range(ui(p,8)):
        x=i+ui(p,28+4*j);values.append(p[x+2:x+2+2*us(p,x)].decode('utf-16le'))
    return values
with zipfile.ZipFile(apk) as z:
    assert not z.testzip()
    for file in z.infolist():
        local=file.header_offset
        if file.compress_type==0:assert (local+30+us(raw,local+26)+us(raw,local+28))%4==0
    a=z.read('resources.arsc')
    assert ui(a,4)==len(a) and us(a)==2
    (_,gp),(_,package)=chunks(a[12:]);assert ui(package,8)==127
    assert all(p in z.namelist() for p in strs(gp))
    ty,ke,spec,table=chunks(package[us(package,2):])
    assert strs(ty[1])==['drawable'] and strs(ke[1])==['icon','banner']
    assert table[0]==513 and ui(table[1],12)==2
    m=z.read('AndroidManifest.xml')
    assert ui(m,4)==len(m) and us(m)==3
    tags=[];perms=[];activities=[];stack=[]
    for k,b in chunks(m[8:]):
        if k==1:pool=strs(b)
        if k==258:
            tag=pool[ui(b,20)];stack.append(tag);tags.append(tag);props={}
            for pos in range(36,len(b),20):
                a=pool[ui(b,pos+4)];datatype=b[pos+15];val=ui(b,pos+16)
                props[a]=pool[val] if datatype==3 else val
            if tag=='activity':
                activities.append(props['name'])
                assert bool(props['exported'])==props['name'].endswith('.Home')
            if tag=='uses-permission':perms.append(props['name'])
            if tag=='uses-sdk':assert props=={'minSdkVersion':26,'targetSdkVersion':34}
            if tag=='manifest':assert props['package']=='my.pulse.tv' and props['versionCode']==5 and props['versionName']=='3.0.1'
        if k==259:assert stack.pop()==pool[ui(b,20)]
    assert not stack and perms==['android.permission.INTERNET']
    assert activities==['my.pulse.live.Home','my.pulse.live.Player','my.pulse.live.Provider']
    d=z.read('classes.dex')
    assert d[:8]==b'dex\n035\0' and ui(d,32)==len(d) and ui(d,36)==112
    assert zlib.adler32(d[12:])==ui(d,8) and hashlib.sha1(d[32:]).digest()==d[12:32]
    def array(off,fmt):
        from struct import calcsize
        size=calcsize('<'+fmt)
        return [unpack_from('<'+fmt,d,ui(d,off+4)+i*size) for i in range(ui(d,off))]
    def readleb(p):
        n=0;shift=0
        while True:
            q=d[p];p+=1;n|=(q&127)<<shift;shift+=7
            if q<128:return n,p
    strings=[]
    for p, in array(56,'I'):
        n,i=readleb(p)
        assert d[i+n]==0;strings.append(d[i:i+n].decode())
    types=[strings[q] for q, in array(64,'I')]
    protos=[]
    for sh,t,p in array(72,'III'):
        params=tuple(us(d,p+4+i*2) for i in range(ui(d,p))) if p else ()
        protos.append((t,params))
    fields=[(c,n,t) for c,t,n in array(80,'HHI')]
    methods=[(c,n,p) for c,p,n in array(88,'HHI')]
    for a in [strings,types,protos,fields,methods]:assert a==sorted(set(a))
    defs=array(96,'8I')
    for act in activities:assert ('L'+act.replace('.','/')+';') in [types[c[0]] for c in defs]
    count=0
    for c,_,_,_,_,_,p,_ in defs:
        sn,p=readleb(p);fn,p=readleb(p);dn,p=readleb(p);vn,p=readleb(p)
        assert sn==0
        field=0
        for j in range(fn):
            diff,p=readleb(p);access,p=readleb(p);field+=diff;assert fields[field][0]==c
        for n in [dn,vn]:
            method=0
            for j in range(n):
                diff,p=readleb(p);access,p=readleb(p);off,p=readleb(p)
                method+=diff;assert methods[method][0]==c and off%4==0
                regs,ins,outs,tries,debug,units=unpack_from('<4HII',d,off)
                assert ins==1+len(protos[methods[method][2]][1]) and regs>=ins
                code=unpack_from('<'+'H'*units,d,off+16)
                i=0;targets=set();starts=set()
                while i<units:
                    starts.add(i);op=code[i]&255;hi=code[i]>>8
                    if 0x6e<=op<=0x72:
                        expected=len(protos[methods[code[i+1]][2]][1])+(op!=0x71)
                        assert expected==hi>>4 and outs>=expected
                        assert all((code[i+2]>>(j*4))&15<regs for j in range(expected))
                        i+=3
                    elif op in [10,12,14,15]:assert hi<regs;i+=1
                    elif op in [0x54,0x5b]:assert hi%16<regs and hi>>4<regs and code[i+1]<len(fields);i+=2
                    elif op in [19,26,28,31,34,56]:
                        assert hi<regs
                        if op==56:targets.add(i+code[i+1])
                        i+=2
                    else:raise ValueError(op)
                assert targets<=starts and i==units
                count+=1
    assert len(defs)==8 and count==23
    assert b'file:///android_asset/index.html' in d and b'Back to Pulse TV' in d and b'pulsetv://play?' in d
    assert b'android.intent.action.VIEW' not in d and b'addJavascriptInterface' not in d
    assert b'android.intent.extra.ALLOW_MULTIPLE' in d and b'onPageFinished' in d
    assert b'Lmy/pulse/live/Provider;' in d and b'onShowCustomView' in d
    print('Manifest, resources, ZIP, and DEX checks pass.',count,'methods.')
    page=z.read('assets/index.html')
    assert b'video/mp4;base64,' in page and b'<script src=' not in page
    assert page.count(b'<script>')==14
    if Path('PulseTV.html').exists():
        browser=Path('PulseTV.html').read_bytes()
        assert browser[browser.index(b'<title>'):]==page[page.index(b'<title>'):]
    print('App payload matches browser build below policy header.')

