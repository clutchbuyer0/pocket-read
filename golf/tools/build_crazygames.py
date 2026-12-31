#!/usr/bin/env python3
"""Make golf/crazygames/: a self-contained copy of the game for upload to CrazyGames.

Everything the game loads sits inside that one folder with relative paths (Three.js,
the shared body code, fonts, the golfer model, voices and sounds). Portal-unfriendly bits
are left out: full screen buttons, the Football link, the Add to Home Screen tip, the
service worker and app manifest, the auto-update check, and the game link in shared results.
Run from anywhere:  python3 golf/tools/build_crazygames.py
"""
import os, re, shutil, sys
G = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # golf/
R = os.path.dirname(G)                                               # repo root
PLAIN = '--plain' in sys.argv   # the same game for other sites (itch.io, Newgrounds, Game Jolt): no CrazyGames SDK
OUT = os.path.join(G, 'webgame' if PLAIN else 'crazygames')

def must(s, a, b, n=1):
    if s.count(a) != n: sys.exit(f'build_crazygames: expected {n} of {a[:70]!r}, found {s.count(a)}')
    return s.replace(a, b)

if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(os.path.join(OUT, 'vendor')); os.makedirs(os.path.join(OUT, 'shared'))
for d in ['remy', 'sfx', 'voice', 'bodies']: shutil.copytree(os.path.join(G, d), os.path.join(OUT, d))
shutil.copy(os.path.join(R, 'vendor', 'three.bundle.js'), os.path.join(OUT, 'vendor'))
shutil.copy(os.path.join(R, 'vendor', 'THREE-LICENSE.txt'), os.path.join(OUT, 'vendor'))
for f in ['athlete.js', 'fonts.css', 'ui.css']: shutil.copy(os.path.join(R, 'shared', f), os.path.join(OUT, 'shared'))
shutil.copytree(os.path.join(R, 'shared', 'fonts'), os.path.join(OUT, 'shared', 'fonts'))
shutil.copy(os.path.join(G, 'icon-512.png'), os.path.join(OUT, 'icon-512.png'))

js = open(os.path.join(G, 'golf.js')).read()
js = must(js, "from '../vendor/three.bundle.js'", "from './vendor/three.bundle.js'")
js = re.sub(r"from '\.\./shared/athlete\.js(\?v=[0-9a-f]+)?'", lambda m: f"from './shared/athlete.js{m.group(1) or ''}'", js)
js = must(js, "HIO_URL = 'https://clutchbuyer0.github.io/pocket-read/golf/'", "HIO_URL = ''")
open(os.path.join(OUT, 'golf.js'), 'w').write(js)

h = open(os.path.join(G, 'index.html')).read()
h = must(h, 'href="../shared/fonts.css"', 'href="shared/fonts.css"')
h = must(h, 'href="../shared/ui.css"', 'href="shared/ui.css"')
h = re.sub(r'\s*<link rel="manifest"[^>]*>', '', h)
h = re.sub(r'\s*<link rel="apple-touch-icon"[^>]*>', '', h)
h = re.sub(r'\s*<meta name="apple-mobile-web-app[^>]*>', '', h)
h = re.sub(r'<p id="a2hs".*?</p>\s*<script>.*?</script>', '', h, flags=re.S)
h = re.sub(r'<div class="row2" id="setLinks">.*?</div>', '', h, flags=re.S)
h = re.sub(r"<script>if \('serviceWorker' in navigator\).*?</script>", '', h, flags=re.S)
h = re.sub(r"<script>/\* if this page is an old cached copy.*?</script>", '', h, flags=re.S)
SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'   # the portal's SDK: the one outside file allowed, and it must come from them
h = must(h, '<head>', '<head>\n<script>window.CRAZY = true;</script>\n' if PLAIN else '<head>\n<script>window.CRAZY = true;</script>\n<script src="' + SDK_URL + '"></script>\n' + """<script>/* start the portal SDK before the game reads its saves; never wait more than 6 s */
window.CG_READY = new Promise(function(res){ var done = false, fin = function(){ if (!done){ done = true; res(); } }; setTimeout(fin, 6000);
  try { var S = window.CrazyGames && window.CrazyGames.SDK; if (!S) return fin();
    S.init().then(function(){ if (S.environment !== 'disabled'){ window.CG = S; try { S.game.loadingStart(); } catch(e){} } fin(); }).catch(fin); } catch(e){ fin(); } });</script>""")
h = re.sub(r'<title>[^<]*</title>', '<title>Caddie Golf</title>', h)   # the name players search for on portals
open(os.path.join(OUT, 'index.html'), 'w').write(h)

# nothing may point outside the folder
bad = []
for root, _, files in os.walk(OUT):
    for f in files:
        if not f.endswith(('.html', '.js', '.css', '.json')) or f in ('three.bundle.js',): continue
        t = open(os.path.join(root, f), encoding='utf-8', errors='ignore').read()
        for m in re.finditer(r"""(?:src|href)=["']([^"'#]+)|url\(['"]?([^)'"]+)|from ['"]([^'"]+)|fetch\(\s*['"`]([^'"`]+)""", t):
            u = next(g for g in m.groups() if g)
            inside = os.path.abspath(os.path.join(root, u.split('?')[0])).startswith(OUT + os.sep)
            if (u.startswith(('http:', 'https:', '//', '/')) or not inside) and 'www.w3.org' not in u and u != SDK_URL: bad.append(f'{f}: {u}')
        for m in re.finditer(r"https?://[^\s'\"`)<]+", t):
            if 'www.w3.org' not in m.group(0) and m.group(0) != SDK_URL: bad.append(f'{f}: {m.group(0)}')
for b in bad: print('OUTSIDE LINK', b)
for f in ['manifest.webmanifest', 'sw.js', 'version.txt']: assert not os.path.exists(os.path.join(OUT, f))
size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(OUT) for f in fs)
print(f'{"web" if PLAIN else "crazygames"} build: {size/1e6:.1f} MB in {sum(len(fs) for _, _, fs in os.walk(OUT))} files' + (' — FIX THE LINKS ABOVE' if bad else ', no outside links'))
sys.exit(1 if bad else 0)
