#!/usr/bin/env python3
"""Сборка для сервера игры: deploy/kazan/ (index.html, js/, kazan.json, mod.html) — её раздаёт server/node/server.js."""
import os, shutil, sys
ROOT = os.path.join(os.path.dirname(__file__), '..')
SITE = os.path.join(ROOT, 'site')
OUT = os.path.join(ROOT, 'deploy', 'kazan')
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
body = open(os.path.join(SITE, 'zhivaya-kazan.html'), encoding='utf-8').read()
head = ('<!doctype html><html lang="ru"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<meta name="description" content="Живая Казань — городская симуляция на реальной карте центра Казани: жители, транспорт, митинги, чат. IKS AI Systems">'
        '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style>'
        '</head><body>')
# Метка версии у каждого скрипта (по содержимому файла): после заливки браузер берёт свежий js, а не старый из кэша
import re, hashlib
def _ver(m):
    p = os.path.join(SITE, 'js', m.group(1))
    h = hashlib.md5(open(p, 'rb').read()).hexdigest()[:8] if os.path.exists(p) else '0'
    return 'src="js/%s?v=%s"' % (m.group(1), h)
body = re.sub(r'src="js/([\w.-]+\.js)(?:\?v=[^"]+)?"', _ver, body)
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(head + body + '</body></html>')
shutil.copytree(os.path.join(SITE, 'js'), os.path.join(OUT, 'js'))
shutil.copy(os.path.join(SITE, 'kazan.json'), OUT)
if os.path.isdir(os.path.join(SITE, 'map')):
    shutil.copytree(os.path.join(SITE, 'map'), os.path.join(OUT, 'map'))   # карта всей Казани кусками
if os.path.exists(os.path.join(SITE, 'mod.html')):
    shutil.copy(os.path.join(SITE, 'mod.html'), OUT)   # страница модератора
if os.path.isdir(os.path.join(SITE, 'img')):
    shutil.copytree(os.path.join(SITE, 'img'), os.path.join(OUT, 'img'))
    import base64
    _vdir = os.path.join(OUT, 'img', 'video')
    if os.path.isdir(_vdir):
        for _fn in os.listdir(_vdir):
            if _fn.endswith('.b64'):
                _sp = os.path.join(_vdir, _fn)
                _dp = _sp[:-4]
                with open(_dp, 'wb') as _of:
                    _of.write(base64.b64decode(open(_sp, 'r', encoding='ascii').read()))
                os.remove(_sp)
if os.path.isdir(os.path.join(SITE, 'fonts')):
    shutil.copytree(os.path.join(SITE, 'fonts'), os.path.join(OUT, 'fonts'))   # шрифты — свои, не с Google
for f in ('privacy.html', 'terms.html', 'prices.html', 'pay.html', 'evening.html'):   # политика, соглашение, цены, оплата
    if os.path.exists(os.path.join(SITE, f)):
        shutil.copy(os.path.join(SITE, f), OUT)
print('deploy →', OUT)
