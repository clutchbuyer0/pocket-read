#!/usr/bin/env python3
"""Make dist/football-crazygames/ and its .zip: a self-contained copy of football for upload to CrazyGames.

Everything the game loads sits in that one folder with relative paths. Left out: the link to golf, the full
screen buttons, the auto-update check and our own web address. dist/ is git-ignored; rebuild whenever needed.
  python3 tools/build_football.py            CrazyGames (with their SDK: ads, saves, mute)
  python3 tools/build_football.py --plain    other sites, no SDK and no ads: dist/football-web/
"""
import os, re, shutil, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLAIN = '--plain' in sys.argv
OUT = os.path.join(R, 'dist', 'football-web' if PLAIN else 'football-crazygames')
SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'   # the one outside file allowed; it must come from them

def must(s, a, b, n=1):
    if s.count(a) != n: sys.exit(f'build_football: expected {n} of {a[:70]!r}, found {s.count(a)}')
    return s.replace(a, b)
def cut(s, pattern):
    s, n = re.subn(pattern, '', s, flags=re.S)
    if n != 1: sys.exit(f'build_football: expected 1 match of {pattern!r}, found {n}')
    return s

if os.path.isdir(OUT): shutil.rmtree(OUT)
for src in ['js/football3d.js', 'shared/athlete.js', 'shared/bake.js', 'shared/fonts.css', 'vendor/three.bundle.js', 'vendor/THREE-LICENSE.txt']:
    os.makedirs(os.path.dirname(os.path.join(OUT, src)), exist_ok=True); shutil.copy(os.path.join(R, src), os.path.join(OUT, src))
shutil.copytree(os.path.join(R, 'shared', 'fonts'), os.path.join(OUT, 'shared', 'fonts'))

h = open(os.path.join(R, 'index.html')).read()
h = cut(h, r'<meta name="claude:search"[^>]*>\n')
h = cut(h, r'<script>/\* if this page is an old cached copy.*?</script>\n')
h = cut(h, r'\s*<a class="ghost" href="golf/".*?</a>')
h = must(h, "GAME_URL = 'https://clutchbuyer0.github.io/pocket-read/'", "GAME_URL = ''")
head = '<head>\n<script>window.CRAZY = true;</script>\n'
if not PLAIN:
    head += '<script src="' + SDK_URL + '"></script>\n' + """<script>/* start the portal SDK before the game reads its saves; never wait more than 6 s */
window.CG_READY = new Promise(function(res){ var done = false, fin = function(){ if (!done){ done = true; res(); } }; setTimeout(fin, 6000);
  try { var S = window.CrazyGames && window.CrazyGames.SDK; if (!S) return fin();
    S.init().then(function(){ if (!done && S.environment !== 'disabled'){ window.CG = S; try { S.game.loadingStart(); } catch(e){} } fin(); }).catch(fin); } catch(e){ fin(); } });</script>\n"""
    h = must(h, '<script>\n{\n', '<script type="module">\nawait window.CG_READY;\n{\n')
h = must(h, '<head>\n', head)
open(os.path.join(OUT, 'index.html'), 'w').write(h)

bad = []
for root, _, files in os.walk(OUT):
    for f in files:
        if f.endswith(('.html', '.js', '.css')) and f != 'three.bundle.js':
            for m in re.finditer(r"https?://[^\s'\"`)<]+", open(os.path.join(root, f), encoding='utf-8').read()):
                if 'www.w3.org' not in m.group(0) and m.group(0) != SDK_URL: bad.append(f'{f}: {m.group(0)}')
if bad: sys.exit('OUTSIDE LINKS:\n' + '\n'.join(bad))
shutil.make_archive(OUT, 'zip', OUT)
print(f'{os.path.relpath(OUT, R)}: {sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(OUT) for f in fs)/1e6:.1f} MB, no outside links; zip {os.path.getsize(OUT + ".zip")/1e6:.2f} MB')
