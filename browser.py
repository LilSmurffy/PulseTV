from pathlib import Path
import base64
root=Path(__file__).resolve().parent/'assets'
def resource(file,kind):
    return 'data:'+kind+';base64,'+base64.b64encode((root/file).read_bytes()).decode()
page=(root/'index.html').read_text()
page=page.replace('href="icon.svg"','href="'+resource('icon.svg','image/svg+xml')+'"')
style=(root/'app.css').read_text()
for file in root.iterdir():
    if file.suffix in ('.ttf','.webp'):
        style=style.replace('url('+file.name+')','url('+resource(file.name,'font/ttf' if file.suffix=='.ttf' else 'image/webp')+')')
page=page.replace('<link rel="stylesheet" href="app.css">','<style>'+style+'</style>')
for file in root.glob('*.js'):
    code=file.read_text().replace("'stereo.mp4'","'"+resource('stereo.mp4','video/mp4')+"'")
    page=page.replace('<script src="'+file.name+'"></script>','<script>'+code+'</script>')
page=page.replace("script-src 'self' 'unsafe-inline';","script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net/npm/hls.js@1.6.13/dist/hls.min.js; worker-src blob:;")
page=page.replace('</body>','<!--\n'+'\n'.join(p.read_text() for p in root.glob('*.txt')).replace('--','—')+'\n-->\n</body>')
Path('PulseTV.html').write_text(page)

