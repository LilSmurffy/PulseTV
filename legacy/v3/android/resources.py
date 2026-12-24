"""Binary Android manifest and a drawable table for launcher artwork."""
from dex import u2,u4,pad
pkg='my.pulse.live'  # Java class package
appid='my.pulse.tv'  # Installed application ID (new signing key from 3.0.1)
nil=0xffffffff
def chunk(kind,head,body):
    return u2(kind,len(head)+8)+u4(len(head)+8+len(body))+head+body
def pool(strings):
    raw=b'';offsets=[]
    for s in strings:
        offsets.append(len(raw));raw+=u2(len(s))+s.encode('utf-16le')+u2(0)
    return chunk(1,u4(len(strings),0,0,28+4*len(strings),0),u4(*offsets)+raw+pad(raw))
def table():
    globalpool=pool(['res/drawable/icon.png','res/drawable/banner.png'])
    types=pool(['drawable']);keys=pool(['icon','banner'])
    package=u4(127)+appid.encode('utf-16le').ljust(256,b'\0')+u4(288,1,288+len(types),2,0)
    spec=chunk(0x0202,u4(1,2),u4(0,0))
    config=u4(64)+bytes(60)
    entry=lambda i:u2(8,0)+u4(i)+u2(8,0x300)+u4(i)
    table=chunk(0x0201,u4(1,2,20+len(config)+8)+config,u4(0,16)+entry(0)+entry(1))
    package=chunk(0x200,package,types+keys+spec+table)
    return chunk(2,u4(1),globalpool+package)
def manifest():
    attr=dict(theme=0x01010000,label=0x01010001,icon=0x01010002,name=0x01010003,
      exported=0x01010010,configChanges=0x0101001f,minSdkVersion=0x0101020c,
      versionCode=0x0101021b,versionName=0x0101021c,targetSdkVersion=0x01010270,
      allowBackup=0x01010280,required=0x0101028e,hardwareAccelerated=0x010102d3,
      banner=0x010103f2,usesCleartextTraffic=0x010104ec)
    strings=list(attr); nodes=[]
    def idx(s):
        if s not in strings:strings.append(s)
        return strings.index(s)
    def node(t,b):nodes.append(chunk(t,u4(len(nodes)+1,nil),b))
    ns=idx('http://schemas.android.com/apk/res/android');android=idx('android')
    def start(tagname,**params):
        tag=idx(tagname);props=b''
        for key,v in sorted(params.items(),key=lambda kv:attr.get(kv[0],nil)):
            raw=nil
            if isinstance(v,str):raw=idx(v);t=3;v=raw
            elif isinstance(v,bool):t=18;v=nil if v else 0
            elif key in ['theme','icon','banner']:t=1
            elif key=='configChanges':t=17
            else:t=16
            props+=u4(ns if key in attr else nil,idx(key),raw)+u2(8,t<<8)+u4(v)
        node(258,u4(nil,tag)+u2(20,20,len(params),0,0,0)+props)
    def end(name):node(259,u4(nil,idx(name)))
    def tag(key,**kw):start(key,**kw);end(key)
    node(256,u4(android,ns))
    start('manifest',package=appid,versionCode=5,versionName='3.0.1')
    tag('uses-sdk',minSdkVersion=26,targetSdkVersion=34)
    tag('uses-permission',name='android.permission.INTERNET')
    tag('uses-feature',name='android.hardware.touchscreen',required=False)
    tag('uses-feature',name='android.software.leanback',required=False)
    start('application',label='Pulse TV 3.0.1',theme=0x0103022e,hardwareAccelerated=True,allowBackup=False,
          usesCleartextTraffic=False,icon=0x7f010000,banner=0x7f010001)
    start('activity',name=pkg+'.Home',exported=True,configChanges=0x4b0)
    start('intent-filter')
    tag('action',name='android.intent.action.MAIN')
    tag('category',name='android.intent.category.LAUNCHER')
    tag('category',name='android.intent.category.LEANBACK_LAUNCHER')
    end('intent-filter');end('activity')
    tag('activity',name=pkg+'.Player',theme=0x0103022f,exported=False,configChanges=0x4b0)
    tag('activity',name=pkg+'.Provider',theme=0x0103022e,exported=False,configChanges=0x4b0)
    end('application');end('manifest');node(257,u4(android,ns))
    return chunk(3,b'',pool(strings)+chunk(384,b'',u4(*attr.values()))+b''.join(nodes))

