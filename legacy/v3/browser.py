from pathlib import Path
import base64
root=Path(__file__).resolve().parent/'assets'
def resource(file,kind):
    return 'data:'+kind+';base64,'+base64.b64encode((root/file).read_bytes()).decode()
page=(root/'index.html').read_text(encoding='utf-8')
page=page.replace('href="icon.svg"','href="'+resource('icon.svg','image/svg+xml')+'"')
style='\n'.join((root/file).read_text(encoding='utf-8') for file in ['app.css','live.css','studio.css','media.css'])
for hosted in ('<link rel="stylesheet" href="media.css">','<link rel="stylesheet" href="studio.css">','<link rel="manifest" href="manifest.webmanifest">','<link rel="apple-touch-icon" href="app-icon.png">'):
    page=page.replace(hosted,'')
page=page.replace('<link rel="stylesheet" href="live.css">','')
for file in root.iterdir():
    if file.suffix in ('.ttf','.webp'):
        style=style.replace('url('+file.name+')','url('+resource(file.name,'font/ttf' if file.suffix=='.ttf' else 'image/webp')+')')
page=page.replace('<link rel="stylesheet" href="app.css">','<style>'+style+'</style>')
for file in root.glob('*.js'):
    code=file.read_text(encoding='utf-8').replace("'stereo.mp4'","'"+resource('stereo.mp4','video/mp4')+"'")
    page=page.replace('<script src="'+file.name+'"></script>','<script>'+code+'</script>')
page=page.replace('</body>','<!--\n'+'\n'.join(p.read_text(encoding='utf-8') for p in sorted(root.glob('*.txt'))).replace('--','—')+'\n-->\n</body>')
Path('PulseTV.html').write_text(page,encoding='utf-8')

