#!/usr/bin/env python3
"""Build dist/glasshouse-dock.zip, the dock as a Glasshouse launcher.

Upload it on Glasshouse's Home tab: Custom > Upload a launcher. The paintings
are made 1920 x 1080 or smaller, which is all a launcher page draws, so the
zip stays well under Glasshouse's 50 MB upload limit.

    python3 tools/pack-launcher.py
Needs Pillow (pip install pillow).
"""
import io, json, os, sys, zipfile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'dist', 'glasshouse-dock.zip')
PAGES = ['index.html', 'settings.html', 'dock-api.js']

def jpeg(path, box):
    im = Image.open(path)
    im.thumbnail(box, Image.LANCZOS)
    b = io.BytesIO()
    im.convert('RGB').save(b, 'JPEG', quality=85, optimize=True, progressive=True)
    return b.getvalue(), im.size

def main():
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    version = open(os.path.join(ROOT, 'VERSION')).read().strip()
    gallery = json.load(open(os.path.join(ROOT, 'gallery', 'gallery.json'), encoding='utf-8-sig'))
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
        for name in PAGES:
            z.write(os.path.join(ROOT, 'launcher', name), name)
        z.writestr('appinfo.json', json.dumps({'id': 'glasshouse-dock', 'title': 'Glasshouse Dock', 'version': version,
                                               'main': 'index.html', 'type': 'web'}, indent=1))
        z.write(os.path.join(ROOT, 'LICENSE'), 'LICENSE')
        z.write(os.path.join(ROOT, 'gallery', 'CREDITS.md'), 'gallery/CREDITS.md')
        for p in gallery:
            data, (p['width'], p['height']) = jpeg(os.path.join(ROOT, 'gallery', p['id']), (1920, 1080))
            z.writestr('gallery/' + p['id'], data, zipfile.ZIP_STORED)
            z.writestr('gallery/thumbs/' + p['id'], open(os.path.join(ROOT, 'gallery', 'thumbs', p['id']), 'rb').read(), zipfile.ZIP_STORED)
        z.writestr('gallery/gallery.json', json.dumps(gallery, indent=1))
    print('%s: %.1f MB' % (os.path.relpath(OUT, ROOT), os.path.getsize(OUT) / 1048576.0))

if __name__ == '__main__':
    main()
