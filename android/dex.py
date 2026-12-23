"""A small DEX 035 emitter for the Android framework calls in native.py."""
from struct import pack
import hashlib,zlib
def u2(*a):return pack('<'+'H'*len(a),*a)
def u4(*a):return pack('<'+'I'*len(a),*a)
def leb(v):
    assert v>=0
    return bytes([v]) if v<128 else bytes([128|(v&127)])+leb(v>>7)
def pad(a):return bytes(-len(a)%4)
strings=set()
classes={}
types=set()
protos=set()
methods=set()
fields=set()
implementations={}
def typ(t):
    types.add(t);strings.add(t)
def define(t,parent):
    typ(t);typ(parent);classes[t]=parent
def shorty(p):
    return ''.join(x[0] if x[0]!='[' else 'L' for x in (p[0],*p[1]))
def ref(owner,name,r,params):
    p=(r,tuple(params))
    for t in [owner,r,*params]:typ(t)
    protos.add(p);strings.update([shorty(p),name])
    m=(owner,name,p);methods.add(m);return m
def method(owner,name,r,params,registers,body):
    m=ref(owner,name,r,params)
    implementations[m]=(registers,body)
def call(op):
    def emit(owner,name,r,params,*args):
        assert len(args)==len(params)+(op!=0x71)
        assert max(args or (0,))<16 and len(args)<=5
        m=ref(owner,name,r,params)
        c,d,e,f,g=(args+(0,)*5)[:5]
        return (op+len(args)*4096+g*256,('M',m),c+d*16+e*256+f*4096)
    return emit
virtual,sup,direct,static,interface=map(call,range(0x6e,0x73))
def new(r,t):typ(t);return (0x22+r*256,('T',t))
def klass(r,t):typ(t);return (0x1c+r*256,('T',t))
def cast(r,t):typ(t);return (0x1f+r*256,('T',t))
def obj(r):return (0x0c+r*256,)
def val(r):return (0x0a+r*256,)
def const(r,n):return (0x13+r*256,n&65535)
def string(r,s):strings.add(s);return (0x1a+r*256,('S',s))
def field(op,a,b,f):
    owner,n,t=f
    fields.add(f);typ(owner);typ(t);strings.add(n)
    return (op+a*256+b*4096,('F',f))
def put(a,b,f):return field(0x5b,a,b,f)
def get(a,b,f):return field(0x54,a,b,f)
def ret(a=None):return (0x0e,) if a is None else (0x0f+a*256,)
def label(s):return s
def zero(r,where):return (0x38+r*256,('B',where))
def build():
    S,T,P,F,M,C=map(sorted,[strings,types,protos,fields,methods,classes])
    idx={k:{v:i for i,v in enumerate(seq)} for k,seq in zip('STPFM',[S,T,P,F,M])}
    si,ti,pi,fi,mi=[idx[k].__getitem__ for k in 'STPFM']
    off=112
    layout=[(0,1,0)]
    for i,(lst,size) in enumerate(zip([S,T,P,F,M,C],[4,4,12,8,8,32]),1):
        layout.append((i,len(lst),off));off+=len(lst)*size
    b=bytearray(off);ptr=off
    def align():b.extend(pad(b))
    def section(t,n):
        assert n>0;layout.append((t,n,len(b)))
    so={}
    section(0x2002,len(S))
    for s in S:
        assert s.isascii() and '\0' not in s
        so[s]=len(b);b.extend(leb(len(s))+s.encode()+b'\0')
    params=sorted(set(p[1] for p in P if p[1]))
    po={():0}
    align();section(0x1001,len(params))
    for pa in params:
        align();po[pa]=len(b);b.extend(u4(len(pa))+u2(*map(ti,pa)))
    co={}
    align();section(0x2001,len(implementations))
    for m,(nreg,ins) in sorted(implementations.items()):
        align();co[m]=len(b);labels={};pc=0;outs=0
        for op in ins:
            if isinstance(op,str):labels[op]=pc
            else:
                if (op[0]&255) in range(0x6e,0x73):outs=max(outs,op[0]>>12)
                pc+=len(op)
        code=[]
        for op in ins:
            if isinstance(op,str):continue
            start=len(code)
            for word in op:
                if isinstance(word,tuple):
                    k,v=word;word=(labels[v]-start)&65535 if k=='B' else idx[k][v]
                code.append(word)
        b.extend(u2(nreg,1+len(m[2][1]),outs,0)+u4(0,len(code))+u2(*code))
    data={}
    section(0x2000,len(C))
    for cls in C:
        data[cls]=len(b)
        fs=[fi(f) for f in F if f[0]==cls]
        ds=[m for m in M if m in co and m[0]==cls and m[1]=='<init>']
        vs=[m for m in M if m in co and m[0]==cls and m[1]!='<init>']
        b.extend(leb(0)+leb(len(fs))+leb(len(ds))+leb(len(vs)))
        last=0
        for i in fs:b.extend(leb(i-last)+leb(1));last=i
        for order,access in [(ds,0x10001),(vs,1)]:
            last=0
            for m in order:
                b.extend(leb(mi(m)-last)+leb(access)+leb(co[m]));last=mi(m)
    align();mapoff=len(b);section(0x1000,1)
    b.extend(u4(len(layout))+b''.join(u2(k,0)+u4(n,x) for k,n,x in layout))
    ids=b''.join(u4(so[s]) for s in S)+b''.join(u4(si(t)) for t in T)
    ids+=b''.join(u4(si(shorty(p)),ti(p[0]),po[p[1]]) for p in P)
    ids+=b''.join(u2(ti(c),ti(t))+u4(si(n)) for c,n,t in F)
    ids+=b''.join(u2(ti(c),pi(p))+u4(si(n)) for c,n,p in M)
    ids+=b''.join(u4(ti(c),1,ti(classes[c]),0,0xffffffff,0,data[c],0) for c in C)
    assert len(ids)==ptr-112
    b[112:ptr]=ids
    header=b'dex\n035\0'+bytes(24)+u4(len(b),112,0x12345678,0,0,mapoff)
    header+=b''.join(u4(n,o) for _,n,o in layout[1:7])+u4(len(b)-ptr,ptr)
    assert len(header)==112
    b[:112]=header;b[12:32]=hashlib.sha1(b[32:]).digest();b[8:12]=u4(zlib.adler32(b[12:]))
    return bytes(b)

