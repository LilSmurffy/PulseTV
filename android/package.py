"""Build the personal Android package. Uses cryptography for standard APK v2 signing."""
from pathlib import Path
from struct import pack,unpack_from
import datetime,hashlib,io,zipfile,os,sys
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization as ser
from cryptography.hazmat.primitives.asymmetric import rsa,padding
from cryptography.x509.oid import NameOID
import native,resources
from dex import u4
folder=Path(__file__).resolve().parent
def unsigned(html):
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        for filename,data in [
            ('AndroidManifest.xml',resources.manifest()),('resources.arsc',resources.table()),
            ('res/drawable/icon.png',(folder/'icon.png').read_bytes()),
            ('res/drawable/banner.png',(folder/'banner.png').read_bytes()),
            ('classes.dex',native.build()),('assets/index.html',html)]:
            info=zipfile.ZipInfo(filename,(2026,12,23,0,0,0))
            if filename.endswith('.html'):info.compress_type=zipfile.ZIP_DEFLATED
            else:
                gap=-(buf.tell()+30+len(filename))%4
                if gap:info.extra=pack('<HH',0xcafe,gap)+bytes(gap)
            z.writestr(info,data)
    return buf.getvalue()
def certificate():
    # Reuse a developer's own signing key if a PEM path is provided.
    keypath=os.environ.get('PULSE_KEY')
    if keypath:
        key=ser.load_pem_private_key(Path(keypath).read_bytes(),password=None)
    else:key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
    name=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Pulse TV Community Build')])
    cert=(x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
        .serial_number(1001).not_valid_before(datetime.datetime(2026,1,1,tzinfo=datetime.timezone.utc))
        .not_valid_after(datetime.datetime(2056,1,1,tzinfo=datetime.timezone.utc)).sign(key,hashes.SHA256()))
    return key,cert
def lp(x):return u4(len(x))+x
def digest(parts):
    sh=lambda x:hashlib.sha256(x).digest()
    ds=[sh(b'\xa5'+lp(data[p:p+1048576])) for data in parts for p in range(0,len(data),1048576)]
    return sh(b'\x5a'+u4(len(ds))+b''.join(ds))
def sign(raw):
    assert raw[-22:-18]==b'PK\x05\x06'
    off=unpack_from('<I',raw,len(raw)-6)[0]
    parts=[raw[:off],raw[off:-22],raw[-22:]]
    key,cert=certificate()
    alg=u4(0x0103)
    signed=lp(lp(alg+lp(digest(parts))))+lp(lp(cert.public_bytes(ser.Encoding.DER)))+lp(b'')
    sig=key.sign(signed,padding.PKCS1v15(),hashes.SHA256())
    pub=key.public_key().public_bytes(ser.Encoding.DER,ser.PublicFormat.SubjectPublicKeyInfo)
    signer=lp(signed)+lp(lp(alg+lp(sig)))+lp(pub)
    pair=u4(0x7109871a)+lp(lp(signer))
    item=pack('<Q',len(pair))+pair
    size=pack('<Q',len(item)+24)
    block=size+item+size+b'APK Sig Block 42'
    return raw[:off]+block+raw[off:-6]+u4(off+len(block))+raw[-2:]
if __name__=='__main__':
    page=Path(sys.argv[1] if len(sys.argv)>1 else 'PulseTV.html').read_text()
    page=page.replace(' https://cdn.jsdelivr.net/npm/hls.js@1.6.13/dist/hls.min.js','')
    page=page.replace("script-src 'self' 'unsafe-inline'","script-src 'unsafe-inline'")
    result=sign(unsigned(page.encode()))
    Path('PulseTV.apk').write_bytes(result)
    print('Signed PulseTV.apk',len(result))

