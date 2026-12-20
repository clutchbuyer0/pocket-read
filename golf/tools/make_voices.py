"""Record the golf commentary with Kokoro (open-weight TTS, Apache-2.0) and pack it for the game.

Reads the TL block out of golf/golf.js, splits every line into the pieces the game stitches together
(text pieces plus numbers), renders each piece once per commentator, trims and levels it, encodes it
as a small mp3, and writes voice/w.bin + voice/w.json (Walt) and voice/j.bin + voice/j.json (June).

  pip install kokoro-onnx soundfile ; ffmpeg on PATH
  model files: kokoro-v1.0.onnx and voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx releases
  python3 golf/tools/make_voices.py <model.onnx> <voices.bin>
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__)); GOLF = os.path.dirname(HERE)
VOICES = {'w': ('am_michael', 1.02), 'j': ('af_heart', 1.0)}
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split()
def words(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + ('' if n % 10 == 0 else '-' + ONES[n % 10])
    if n == 100: return 'one hundred'
    h, r = divmod(n, 100)
    return ONES[h] + (' hundred' if r == 0 else ' oh ' + ONES[r] if r < 10 else ' ' + words(r))
ORDS = {1: 'first', 2: 'second', 3: 'third', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth'}
def ordinal(n):
    if n in ORDS: return ORDS[n]
    if n < 20: return words(n) + 'th'
    t, o = divmod(n, 10)
    if o == 0: return TENS[t][:-1] + 'ieth'
    return TENS[t] + '-' + ordinal(o)

def pieces():
    src = open(os.path.join(GOLF, 'golf.js'), encoding='utf-8').read()
    block = src[src.index('/*TL*/') + 6: src.index('/*/TL*/')]
    TL = json.loads(block[block.index('{'): block.rindex('}') + 1])
    need = {'w': set(), 'j': set()}
    for key, variants in TL.items():
        for t in variants:
            for p in re.split(r'(\{[yfno]\})', t):
                s = p.strip()
                if s and not re.fullmatch(r'\{[yfno]\}', s) and re.search('[a-z]', s, re.I): need[key[0]].add(s)
    out = {}
    for who, texts in need.items():
        d = {s: re.sub(r'^[,.;:\s]+', '', s) for s in texts}
        if who == 'w':
            for n in range(1, 101): d[f'n:{n}'] = words(n)
            for n in range(100, 700): d[f'g:{n}'] = words(n)
            for n in range(1, 100): d[f'o:{n}'] = ordinal(n)
        out[who] = d
    return out

def level(x, sr):
    a = np.abs(x); thr = max(a.max() * .04, 1e-3); idx = np.where(a > thr)[0]
    if len(idx): x = x[max(0, idx[0] - int(.02 * sr)): idx[-1] + int(.05 * sr)]
    rms = np.sqrt(np.mean(x ** 2)) + 1e-9; x = x * (.09 / rms); pk = np.abs(x).max()
    if pk > .95: x = x * (.95 / pk)
    f = int(.008 * sr); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    return x.astype(np.float32)

def main(model, vbin):
    k = Kokoro(model, vbin); P = pieces()
    for who, d in P.items():
        voice, speed = VOICES[who]; blob = bytearray(); idx = {}
        with tempfile.TemporaryDirectory() as td:
            for i, (key, text) in enumerate(sorted(d.items())):
                s, sr = k.create(text, voice=voice, speed=speed, lang='en-us')
                wav, mp3 = os.path.join(td, 'a.wav'), os.path.join(td, 'a.mp3')
                sf.write(wav, level(s, sr), sr)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '24000', '-b:a', '40k', mp3], check=True)
                b = open(mp3, 'rb').read(); idx[key] = [len(blob), len(b)]; blob += b
                if i % 50 == 0: print(who, i, len(d), flush=True)
        open(os.path.join(GOLF, 'voice', who + '.bin'), 'wb').write(blob)
        json.dump(idx, open(os.path.join(GOLF, 'voice', who + '.json'), 'w'), separators=(',', ':'))
        print(who, len(idx), 'pieces', len(blob) // 1024, 'KB')

if __name__ == '__main__':
    main(*sys.argv[1:3])
