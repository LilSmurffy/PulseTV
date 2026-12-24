"""Generate a static HTTPS / Home Screen edition in a dedicated output folder."""
import hashlib, json, shutil, sys
from pathlib import Path

here=Path(__file__).resolve().parent
dest=Path(sys.argv[1] if len(sys.argv)>1 else 'dist').resolve()
dest.mkdir(exist_ok=True,parents=True)
if dest in [here,here/'assets',here/'downloads',here/'android']:raise SystemExit('Choose a new output directory.')
files=[p for p in sorted((here/'assets').iterdir()) if p.is_file() and p.name!='worker.js']
for src in files:shutil.copyfile(src,dest/src.name)
shutil.copyfile(here/'android'/'icon.png',dest/'app-icon.png')
names=[p.name for p in files if p.suffix not in {'.txt','.mp4'}]+['app-icon.png']
digest=hashlib.sha256()
for name in sorted(names):
    digest.update(name.encode());digest.update((dest/name).read_bytes())
worker=(here/'assets'/'worker.js').read_text(encoding='utf-8')
worker=worker.replace('__REVISION__',digest.hexdigest()[:16]).replace('__ASSETS__',json.dumps(names))
(dest/'worker.js').write_text(worker,encoding='utf-8')
print('Static edition',dest,'with',len(names),'app shell files')

