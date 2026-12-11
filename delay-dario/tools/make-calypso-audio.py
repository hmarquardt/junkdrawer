#!/usr/bin/env python3
"""
delay-dario/tools/make-calypso-audio.py

Builds Calypso's voice from properly licensed, authentic horse recordings.

Sources are six CC0 1.0 sounds from Freesound (found through the Openverse API,
which exposes the licence and the creator next to each file). CC0 requires no
attribution, but CREDITS.json records every source anyway so provenance stays
auditable.

The preview MP3s are long takes with silence, handling noise and several
vocalisations. This tool decodes each one, finds the highest-energy window,
trims it at natural boundaries, fades the edges, normalises the peak to
-3 dBFS and encodes a small mono MP3.

    python3 delay-dario/tools/make-calypso-audio.py

Outputs delay-dario/audio/calypso-*.mp3 and delay-dario/audio/CREDITS.json.
Requires ffmpeg/ffprobe and numpy.
"""
import json
import os
import subprocess
import sys
import urllib.request

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_DIR = os.path.join(ROOT, 'delay-dario', 'audio')
SRC_DIR = os.path.join(ROOT, 'delay-dario', 'art', 'out', 'audio-src')
RATE = 32000

# cue name, source id, source url (CC0 preview), title, creator, page, seconds
CUES = [
    dict(out='calypso-whinny', cid='149024',
         url='https://cdn.freesound.org/previews/149/149024_2581089-hq.mp3',
         title='Horse_Whinny.wav', creator='foxen10',
         page='https://freesound.org/people/foxen10/sounds/149024',
         target=1.55, cap=2.4, skip=0.0,
         note='enthusiastic whinny — negative-scoring throw'),
    dict(out='calypso-snort', cid='475479',
         url='https://cdn.freesound.org/previews/475/475479_7009965-hq.mp3',
         title='Horse(snort)_2.wav', creator='o_ciz',
         page='https://freesound.org/people/o_ciz/sounds/475479',
         target=0.62, cap=0.9, skip=0.0,
         note='disapproving snort — positive-scoring throw'),
    dict(out='calypso-neigh', cid='675419',
         url='https://cdn.freesound.org/previews/675/675419_2524442-hq.mp3',
         title='S01-06_Excited horse whinny; strange squealing; some distortion.wav',
         creator='craigsmith', page='https://freesound.org/people/craigsmith/sounds/675419',
         target=1.9, cap=2.6, skip=0.0,
         note='agitated neigh — three positive throws in a row'),
    dict(out='calypso-round', cid='510903',
         url='https://cdn.freesound.org/previews/510/510903_11157357-hq.mp3',
         title='Horse_neighing.wav', creator='Lydmakeren',
         page='https://freesound.org/people/Lydmakeren/sounds/510903',
         target=2.2, cap=3.0, skip=0.0,
         note='dramatic whinny — between tournament rounds'),
    dict(out='calypso-final-up', cid='675419',
         url='https://cdn.freesound.org/previews/675/675419_2524442-hq.mp3',
         title='S01-06_Excited horse whinny; strange squealing; some distortion.wav',
         creator='craigsmith', page='https://freesound.org/people/craigsmith/sounds/675419',
         target=1.9, cap=2.4, skip=5.6,
         note='celebratory reaction — final result, strong influence'),
    dict(out='calypso-final-down', cid='437111',
         url='https://cdn.freesound.org/previews/437/437111_2524442-hq.mp3',
         title='G38-16-Four Horse Snorts.wav', creator='craigsmith',
         page='https://freesound.org/people/craigsmith/sounds/437111',
         target=2.1, cap=2.8, skip=0.0,
         note='disappointed reaction — final result, weak influence'),
]


def fetch(cue):
    """Download the CC0 preview once; keep it in the gitignored staging dir."""
    os.makedirs(SRC_DIR, exist_ok=True)
    dst = os.path.join(SRC_DIR, cue['cid'] + '.mp3')
    if os.path.exists(dst) and os.path.getsize(dst) > 2000:
        return dst
    req = urllib.request.Request(cue['url'], headers={'User-Agent': 'junkdrawer/1.0'})
    with urllib.request.urlopen(req, timeout=180) as r, open(dst, 'wb') as f:
        f.write(r.read())
    return dst


def decode(path):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
        stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def best_window(x, seconds, cap, skip):
    """Most energetic span, grown outward to natural boundaries."""
    frame = int(RATE * 0.05)
    start_at = int(RATE * skip)
    body = x[start_at:]
    if len(body) < frame * 3:
        return start_at, len(x)
    n = len(body) // frame
    rms = np.sqrt(np.mean(body[:n * frame].reshape(n, frame) ** 2, axis=1)) + 1e-9
    span = max(1, int(round(seconds / 0.05)))
    span = min(span, n - 1)
    csum = np.concatenate([[0.0], np.cumsum(rms)])
    energy = csum[span:] - csum[:-span]
    start = int(np.argmax(energy))
    peak = rms[start:start + span].mean()

    lo, hi = start, start + span
    limit = int(cap / 0.05)
    while lo > 0 and rms[lo - 1] > peak * 0.18 and (hi - lo) < limit:
        lo -= 1
    while hi < n and rms[hi] > peak * 0.18 and (hi - lo) < limit:
        hi += 1
    a, b = start_at + lo * frame, start_at + min(len(body), hi * frame)
    pad = int(RATE * 0.025)                      # never end on a click
    return max(0, a - pad), min(len(x), b + pad)


def write_cue(x, cue, out_path):
    a, b = best_window(x, cue['target'], cue['cap'], cue['skip'])
    seg = np.array(x[a:b], dtype=np.float32)
    fade = int(RATE * 0.035)
    if len(seg) > fade * 2:
        seg[:fade] *= np.linspace(0, 1, fade)
        seg[-fade:] *= np.linspace(1, 0, fade)
    peak = float(np.max(np.abs(seg))) or 1.0
    seg *= (10 ** (-3 / 20.0)) / peak
    pcm = (np.clip(seg, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1',
         '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-ac', '1', out_path],
        input=pcm, check=True)
    return (b - a) / RATE


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    manifest = []
    for cue in CUES:
        src = fetch(cue)
        x = decode(src)
        out_path = os.path.join(OUT_DIR, cue['out'] + '.mp3')
        dur = write_cue(x, cue, out_path)
        kb = os.path.getsize(out_path) / 1024
        print('%-18s %5.2fs %5.1f KB  %s' % (cue['out'], dur, kb, cue['title'][:40]))
        manifest.append({
            'file': cue['out'] + '.mp3',
            'cue': cue['note'],
            'duration_s': round(dur, 2),
            'source_title': cue['title'],
            'creator': cue['creator'],
            'source_page': cue['page'],
            'source_id': cue['cid'],
            'licence': 'CC0 1.0 Universal (Public Domain Dedication)',
            'processing': 'trimmed to strongest window, 35 ms fades, peak -3 dBFS, mono 64 kbps MP3'
        })
    with open(os.path.join(OUT_DIR, 'CREDITS.json'), 'w', encoding='utf-8') as f:
        json.dump({
            'note': 'All recordings are CC0 1.0; attribution is given for provenance only.',
            'generated_by': 'delay-dario/tools/make-calypso-audio.py',
            'cues': manifest
        }, f, indent=2)
        f.write('\n')
    print('wrote', os.path.join(OUT_DIR, 'CREDITS.json'))


if __name__ == '__main__':
    sys.exit(main())
