"""Builds the Android APK without the Android SDK.

    python3 scripts/android/package.py --android-jar android.jar --dx <classes dir or jar> --key key.pem --out PulseTV.apk

Uses the same Java sources and AndroidManifest.xml as the Gradle project in shells/android.
Needs a JDK, the `cryptography` package, an API 34 android.jar and AOSP's dx compiler.
See docs/BUILD.md for where to get them.
"""
import argparse, datetime, hashlib, io, os, re, subprocess, sys, tempfile, zipfile
from pathlib import Path
from struct import pack, unpack_from
import xml.etree.ElementTree as ET
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.x509.oid import NameOID

root = Path(__file__).resolve().parents[2]
main = root / 'shells/android/app/src/main'
NS = '{http://schemas.android.com/apk/res/android}'
NIL = 0xffffffff
u2 = lambda *a: pack('<' + 'H' * len(a), *a)
u4 = lambda *a: pack('<' + 'I' * len(a), *a)
pad = lambda b: b + bytes(-len(b) % 4)

ATTR = dict(theme=0x01010000, label=0x01010001, icon=0x01010002, name=0x01010003, exported=0x01010010, launchMode=0x0101001d,
    configChanges=0x0101001f, minSdkVersion=0x0101020c, versionCode=0x0101021b, versionName=0x0101021c, windowSoftInputMode=0x0101022b,
    targetSdkVersion=0x01010270, allowBackup=0x01010280, required=0x0101028e, hardwareAccelerated=0x010102d3, banner=0x010103f2,
    usesCleartextTraffic=0x010104ec, resizeableActivity=0x010104f6, supportsPictureInPicture=0x010104f7, foregroundServiceType=0x01010599)
FLAGS = dict(
    configChanges=dict(keyboard=0x10, keyboardHidden=0x20, navigation=0x40, orientation=0x80, screenLayout=0x100, uiMode=0x200, screenSize=0x400, smallestScreenSize=0x800, density=0x1000),
    windowSoftInputMode=dict(adjustResize=0x10), launchMode=dict(singleTask=2), foregroundServiceType=dict(mediaPlayback=2))
REFS = {'@drawable/icon': 0x7f010000, '@drawable/banner': 0x7f010001,
    '@android:style/Theme.DeviceDefault.NoActionBar': 0x01030129, '@android:style/Theme.DeviceDefault.NoActionBar.Fullscreen': 0x0103012a}

def chunk(kind, head, body):
    size = 8 + len(head)
    return u2(kind, size) + u4(size + len(body)) + head + body

def pool(strings):
    data, offsets = b'', []
    for s in strings:
        offsets.append(len(data)); raw = s.encode('utf-16le')
        data += u2(len(raw) // 2) + raw + b'\0\0'
    return chunk(1, u4(len(strings), 0, 0, 28 + 4 * len(strings), 0), u4(*offsets) + pad(data))

def manifest(version, code, application_id):
    tree = ET.parse(main / 'AndroidManifest.xml').getroot()
    tree.set('package', application_id); tree.set(NS + 'versionCode', str(code)); tree.set(NS + 'versionName', version)
    sdk = ET.Element('uses-sdk'); sdk.set(NS + 'minSdkVersion', '26'); sdk.set(NS + 'targetSdkVersion', '34'); tree.insert(0, sdk)
    strings, nodes = list(ATTR), []
    def idx(s):
        if s not in strings: strings.append(s)
        return strings.index(s)
    uri, prefix = idx(NS[1:-1]), idx('android')
    node = lambda kind, body: nodes.append(chunk(kind, u4(1, NIL), body))
    def value(name, v):
        if v.startswith('@'): return NIL, 1, REFS[v]
        if v in ('true', 'false'): return NIL, 18, NIL if v == 'true' else 0
        if name in FLAGS: return NIL, 16 if name == 'launchMode' else 17, sum(FLAGS[name][x] for x in v.split('|'))
        if name in ('versionCode', 'minSdkVersion', 'targetSdkVersion'): return NIL, 16, int(v)
        i = idx(v); return i, 3, i
    def walk(e):
        attrs = sorted(e.attrib.items(), key=lambda kv: ATTR[kv[0][len(NS):]] if kv[0].startswith(NS) else NIL)
        body = b''
        for k, v in attrs:
            android = k.startswith(NS); name = k[len(NS):] if android else k
            raw, kind, data = value(name, v)
            body += u4(uri if android else NIL, idx(name), raw) + u2(8, kind << 8) + u4(data)
        tag = idx(e.tag)
        node(0x102, u4(NIL, tag) + u2(20, 20, len(attrs), 0, 0, 0) + body)
        for c in e: walk(c)
        node(0x103, u4(NIL, tag))
    node(0x100, u4(prefix, uri)); walk(tree); node(0x101, u4(prefix, uri))
    return chunk(3, b'', pool(strings) + chunk(0x180, b'', u4(*ATTR.values())) + b''.join(nodes))

def table(application_id):
    files = ['res/drawable-nodpi/icon.png', 'res/drawable-nodpi/banner.png']
    types, keys = pool(['drawable']), pool(['icon', 'banner'])
    package = u4(0x7f) + application_id.encode('utf-16le').ljust(256, b'\0') + u4(288, 1, 288 + len(types), 2, 0)
    entry = lambda i: u2(8, 0) + u4(i) + u2(8, 0x300) + u4(i)
    config = u4(64) + bytes(10) + u2(0xffff) + bytes(48)      # density "nodpi"
    kinds = chunk(0x201, u4(1, 2, 20 + len(config) + 8) + config, u4(0, 16) + entry(0) + entry(1))
    return chunk(2, u4(1), pool(files) + chunk(0x200, package, types + keys + chunk(0x202, u4(1, 2), u4(0, 0)) + kinds))

def dex(android_jar, dx):
    out = Path(tempfile.mkdtemp())
    env = {k: v for k, v in os.environ.items() if k != 'JAVA_TOOL_OPTIONS'}
    (out / 'c').mkdir()
    subprocess.run(['javac', '-nowarn', '-encoding', 'UTF-8', '-source', '8', '-target', '8', '-bootclasspath', android_jar, '-d', out / 'c', *sorted((main / 'java').rglob('*.java'))], check=True, env=env, stderr=subprocess.DEVNULL)
    subprocess.run(['java', '-cp', dx, 'com.android.dx.command.Main', '--dex', '--min-sdk-version=26', f'--output={out}/classes.dex', out / 'c'], check=True, env=env, stderr=subprocess.DEVNULL)
    return (out / 'classes.dex').read_bytes()

def bundle(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for name, data, store in files:
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            if store:
                gap = -(buf.tell() + 30 + len(name)) % 4
                if gap: info.extra = pack('<HH', 0xcafe, gap) + bytes(gap)
            else: info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)
    return buf.getvalue()

lp = lambda b: u4(len(b)) + b
def digest(parts):
    sha = lambda b: hashlib.sha256(b).digest()
    ds = [sha(b'\xa5' + lp(d[p:p + 1048576])) for d in parts for p in range(0, len(d), 1048576)]
    return sha(b'\x5a' + u4(len(ds)) + b''.join(ds))

def certificate(key):
    # Same subject, serial and dates as 3.0.1. PKCS#1 v1.5 signing is deterministic, so the certificate is identical and updates install.
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'Pulse TV Community Build')])
    day = lambda y: datetime.datetime(y, 1, 1, tzinfo=datetime.timezone.utc)
    return (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(1001)
        .not_valid_before(day(2026)).not_valid_after(day(2056)).sign(key, hashes.SHA256())).public_bytes(ser.Encoding.DER)

def sign(raw, key):
    """APK Signature Scheme v2, RSA PKCS#1 v1.5 with SHA-256."""
    assert raw[-22:-18] == b'PK\x05\x06'
    start = unpack_from('<I', raw, len(raw) - 6)[0]
    parts, alg = [raw[:start], raw[start:-22], raw[-22:]], u4(0x0103)
    signed = lp(lp(alg + lp(digest(parts)))) + lp(lp(certificate(key))) + lp(b'')
    pub = key.public_key().public_bytes(ser.Encoding.DER, ser.PublicFormat.SubjectPublicKeyInfo)
    pair = u4(0x7109871a) + lp(lp(lp(signed) + lp(lp(alg + lp(key.sign(signed, padding.PKCS1v15(), hashes.SHA256())))) + lp(pub)))
    item = pack('<Q', len(pair)) + pair; size = pack('<Q', len(item) + 24)
    block = size + item + size + b'APK Sig Block 42'
    return raw[:start] + block + raw[start:-6] + u4(start + len(block)) + raw[-2:]

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    for a in ('--android-jar', '--dx', '--key', '--out'): ap.add_argument(a, required=True)
    o = ap.parse_args()
    gradle = (root / 'shells/android/app/build.gradle').read_text()
    pick = lambda p: re.search(p, gradle).group(1)
    code, version, app = int(pick(r'versionCode (\d+)')), pick(r"versionName '([^']+)'"), pick(r"applicationId '([^']+)'")
    key = ser.load_pem_private_key(Path(o.key).read_bytes(), password=None)
    art = lambda n: (main / 'res/drawable-nodpi' / n).read_bytes()
    apk = sign(bundle([('AndroidManifest.xml', manifest(version, code, app), False), ('resources.arsc', table(app), True), ('res/drawable-nodpi/icon.png', art('icon.png'), True),
        ('res/drawable-nodpi/banner.png', art('banner.png'), True), ('classes.dex', dex(o.android_jar, o.dx), True), ('assets/index.html', (root / 'build/PulseTV.html').read_bytes(), False)]), key)
    Path(o.out).write_bytes(apk)
    print(f'{o.out}: {app} {version} ({code}), {len(apk) / 1e6:.2f} MB')
