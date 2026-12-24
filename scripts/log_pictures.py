"""Prints small JPEG copies of PNG screenshots to the build log, for reviewers without artifact access."""
import base64, io, sys
from pathlib import Path
from PIL import Image
for f in sorted(Path(sys.argv[1]).glob('*.png')):
    try:
        im = Image.open(f).convert('RGB'); im.thumbnail((640, 640)); b = io.BytesIO(); im.save(b, 'JPEG', quality=55)
        print(f'PICTURE {f.stem} {base64.b64encode(b.getvalue()).decode()}')
    except OSError as e: print('no picture', f.name, e)
