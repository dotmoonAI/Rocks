"""Puts the sounds under the film: python mix.py. Every sound is from ElevenLabs and lives in sounds/. A missing one is named and left out."""
import pathlib, re, subprocess
here = pathlib.Path(__file__).parent; UP = 1.08  # Pebble is a small guy, so his voice sits a little higher
# file, when, how loud (dB), from second, to second, pitch, where (-1 left, 1 right)
CUES = [
 ('bot1', .3, -3, 0, 5, 1, 0), ('bot2', 2.95, -5, 0, 4, 1, .5), ('bot3', 4.85, -4, 0, 2.3, 1, -.5), *[('bot1', 5.3 + i * .23, -9 - i * .5, 0, .85, 1 + (i % 3 - 1) * .07, (-.7, .7, -.3, .4)[i % 4]) for i in range(5)],
 ('nah', 6.95, 3, 0, 1, UP, -.1), ('hi', 8.25, 2, 0, 2, UP, 0), ('name', 10.0, 2, 0, 2.7, UP, 0, 1.08), ('bug', 12.1, 2, .14, 2, 1.04, 0), ('eggs', 13.55, 2, 0, .68, 1.12, 0), ('no', 14.33, 3, .28, 1.15, 1, 0), ('purple', 14.98, 2, .1, 2.64, 1.1, 0, 1.6),
 ('feel', 17.85, 2, 0, 3.1, UP, 0), ('chef', 23.45, 2, 0, 1.7, UP, -.3), ('dinner', 25.6, 2, 0, 3, 1.12, .3), ('like', 28.14 - .3, 2, 0, 2.64, UP, 0), ('like', 30.42, 2, 2.68, 3.62, UP, 0), ('like', 31.36, 2, 4.6, 5.3, UP, 0), ('wifi', 32.28, 2, 0, 2.4, UP, -.2), ('end', 40.75, 2, 0, 2.2, UP, 0),
 *[('chime', t, -13, 0, 1.5, p, x) for t, p, x in [(.05, 1, 0), (2.9, 1.06, .5), (4.8, .94, -.5), (5.25, 1.12, 0), (5.5, 1, .6), (5.75, 1.06, -.6), (6, .94, .2), (6.24, 1.12, .7)]],
 ('roll', 5.15, -6, 0, 1.4, 1, -.4), ('roll', 7.72, -4, 0, .35, 1.3, 0), ('strike', 7.98, 0, 0, 3, 1, 0), ('impact', 8.0, -4, 0, 3, 1, 0), ('thud', 8.95, -5, 0, 1, 1, 0),
 *[('pop', 10.75 + (i + 1) / 11, -15 - (i % 3), 0, .2, 2 + (i * 7 % 5) * .12, 0) for i in range(10)], *[('pop', t, -7, 0, .6, p, 0) for t, p in [(10.25, 1), (12.12, 1.1), (13.62, 1.2), (14.37, .85), (15.12, 1.3)]], *[('whoosh', t, -9, 0, .8, p, 0) for t, p in [(11.7, 1), (13.35, 1.1), (14.1, 1.2), (14.85, 1.05), (17.95, .8), (24.4, 1), (27.85, 1.1), (31.85, 1)]],
 ('heart', 16, -6, 0, 1.2, 1, 0), *[('snap', t, -7, 0, .5, 1, x) for t, x in [(16.5, -.4), (17, .4), (17.5, -.4), (36, -.5), (36.5, .5), (37, -.5), (37.5, .5)]], *[('pop', 19.45 + i / 11.5, -15, 0, .2, 1.4 + i * .1, 0) for i in range(9)],
 ('blip', 22.2, -6, 0, .7, 1, .4), ('blip', 22.8, -6, 0, .7, .85, -.4), ('roll', 24.45, -5, 0, 1.5, .9, .5), ('thud', 25.5, -9, 0, 1, 1.2, .4), ('heart', 27.1, -8, 0, 1.2, 1.1, 0),
 ('pop', 28.5, -5, 0, .6, 1.3, -.2), ('heart', 28.55, -7, 0, 1.2, 1.05, 0), ('pop', 30.5, -5, 0, .6, .7, -.1), *[('hop', t, -7, 0, .8, p, -.2) for t, p in [(33, 1), (34, 1.1), (35, 1.2)]], *[('thud', t + .6, -13, 0, .6, 1.5, -.2) for t in (33, 34, 35)],
 ('riser', 38.65, -7, 0, 1.36, 1, 0), *[('thud', 38.35 + i * .17, -12 + i * .3, 0, .7, 1 + (i % 4) * .12, (-.6, .5, -.2, .7)[i % 4]) for i in range(9)], ('impact', 40.0, -2, 0, 4, 1, 0), ('pop', 42.12, -8, 0, .6, 1.1, 0), ('heart', 42.95, -10, 0, 1.2, 1.2, 0)]
# Where a recording really begins, measured, and how much louder it needs to be.
HIT = {'strike': (.345, 0), 'pop': (.06, 0), 'chime': (0, 9), 'whoosh': (.03, 0), 'roll': (.1, 9), 'riser': (0, 14)}
# Until one has its own recording, it borrows a relative's, at another pitch and a bit quieter or louder.
LIKE = {'blip': ('pop', 1.5, 0), 'snap': ('pop', 1.9, 0), 'hop': ('pop', .75, 0), 'heart': ('chime', 1.25, 0), 'thud': ('impact', 1.5, -7)}
def main():
    global CUES; have = lambda n: (here / f'sounds/{n}.mp3').exists()
    CUES = [(LIKE[c[0]][0], c[1], c[2] + LIKE[c[0]][2], c[3], c[4], c[5] * LIKE[c[0]][1], *c[6:]) if c[0] in LIKE and not have(c[0]) else c for c in CUES]
    CUES = [(c[0], c[1], c[2] + HIT[c[0]][1], c[3] + HIT[c[0]][0], c[4] + HIT[c[0]][0], *c[5:]) if c[0] in HIT else c for c in CUES]
    gone = sorted({c[0] for c in CUES if not (here / f'sounds/{c[0]}.mp3').exists()}); cues = [c for c in CUES if c[0] not in gone]; talk = {'bot1', 'bot2', 'bot3', 'nah', 'hi', 'name', 'bug', 'eggs', 'no', 'purple', 'feel', 'chef', 'dinner', 'like', 'wifi', 'end'}
    names = sorted({c[0] for c in cues}); inputs = ['-i', str(here / 'sounds/music.mp3')] + [a for n in names for a in ('-i', str(here / f'sounds/{n}.mp3'))]; f = []; said, fx = [], []
    count = {n: sum(c[0] == n for c in cues) for n in names}; seen = dict.fromkeys(names, 0)
    for k, n in enumerate(names): f.append(f'[{k + 1}:a]aformat=sample_rates=48000:channel_layouts=mono,asplit={count[n]}' + ''.join(f'[{n}_{i}]' for i in range(count[n])))
    for i, c in enumerate(cues):
        n, at, db, a, b, pitch, x = c[:7]; fast = c[7] if len(c) > 7 else 1; q = seen[n]; seen[n] += 1; L, R = min(1, 1 - x) ** .5, min(1, 1 + x) ** .5; long = (b - a) / pitch / fast
        f.append(f'[{n}_{q}]atrim={a}:{b},asetpts=PTS-STARTPTS,asetrate={48000 * pitch:.0f},aresample=48000,atempo={fast},afade=t=in:d=0.004,afade=t=out:st={max(0, long - .05):.3f}:d=0.05,volume={db}dB,pan=stereo|c0={L:.3f}*c0|c1={R:.3f}*c0,adelay={round(at * 1000)}:all=1[q{i}]'); (said if n in talk else fx).append(f'[q{i}]')
    f.append("[0:a]aformat=sample_rates=48000:channel_layouts=stereo,volume='if(lt(t,6.6),.75,if(lt(t,7.3),.75-.75*(t-6.6)/.7,if(lt(t,7.98),0,.85)))':eval=frame[music]")
    f.append(''.join(said) + f'amix=inputs={len(said)}:normalize=0,asplit[said][key]'); f.append('[music][key]sidechaincompress=threshold=0.03:ratio=3.5:attack=12:release=220[bed]'); parts = '[bed][said]'
    if fx: f.append(''.join(fx) + f'amix=inputs={len(fx)}:normalize=0[fx]'); parts += '[fx]'
    f.append(f'{parts}amix=inputs={3 if fx else 2}:normalize=0,aresample=48000[out]')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', ';'.join(f), '-map', '[out]', '-t', '44.6', '-c:a', 'pcm_f32le', str(here / 'out/raw.wav')], check=True)
    # one gain for the whole film, so the quiet before the strike stays quiet
    loud = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', subprocess.run(['ffmpeg', '-hide_banner', '-i', str(here / 'out/raw.wav'), '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr)[-1])
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(here / 'out/raw.wav'), '-af', f'volume={-14 - loud:.2f}dB,alimiter=limit=0.84:attack=3:release=60:level=false', '-c:a', 'pcm_s16le', str(here / 'out/sound.wav')], check=True)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(here / 'out/silent.mp4'), '-i', str(here / 'out/sound.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', str(here / 'out/rocks-film.mp4')], check=True); print('mixed', len(cues), 'sounds; still missing:', ', '.join(gone) or 'nothing')
if __name__ == '__main__': main()
