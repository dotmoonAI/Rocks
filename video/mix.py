"""Puts the sounds under the film: python mix.py. Every sound, the music and the voice are from ElevenLabs and live in sounds/."""
import pathlib, re, subprocess
here = pathlib.Path(__file__).parent; END = 44
# What part of a recording is used, where in it the hit is, and how loud that hit is. Measured, so a cue below says when you hear it and how loud it is.
CUT = {'hop': (0, .05, .3, .34), 'land': (0, .04, .3, .20), 'off': (.05, .17, .85, .32), 'key': (.72, .74, .82, .13), 'pile': (.42, .44, 1.9, .49), 'like2': (0, .0, .5, .54), 'wink': (0, .04, .6, .08), 'stroke': (.2, .33, 1, .04), 'clack': (.69, .71, .95, .40),
       'roll': (.1, .3, 1.4, .27), 'whoosh': (.03, .13, .4, .70), 'pop': (.05, .06, .4, .82), 'chime': (0, .07, 1.2, .12), 'riser': (.3, 1.34, 1.42, .13), 'impact': (0, .01, 2.6, .85), 'rice': (.11, .11, 2.77, .36), 'dominoes': (.24, .24, 1.86, .18)}
FALL = [6.48, 6.63, 6.73, 7.40, 7.48, 7.54, 7.70]; typing = lambda t, n, gap, db=-19: [('key', t + i * gap, db - (i % 3), 1 + (i * 7 % 5) * .05, 0) for i in range(n)]
# which, when, how loud (dB), pitch, where (-1 left, 1 right)
CUES = [
 # the row of phones
 ('roll', 2.5, -15, .9, -.5), ('whoosh', 5.75, -22, .7, -.4), ('clack', 6.24, -3, .8, -.4), *[('clack', t, -7 + i * .6, .9 + i * .045, -.35 + i * .12) for i, t in enumerate(FALL)], ('dominoes', 6.5, 1, 1.3, -.1), ('dominoes', 6.74, 1, 2.1, .25), ('dominoes', 6.8, -1, 2.6, -.3), ('whoosh', 7.12, -2, .55, 0), ('land', 8, -4, .7, .3), ('impact', 8, -5, 1, 0),
 # three names
 ('whoosh', 8.06, -13, .9, 0), ('roll', 8.45, -13, 1, -.4), *typing(9, 10, .068), *typing(11.4, 9, .068), *typing(13.35, 12, .054), *[x for i, t in enumerate((10, 12, 14)) for x in (('pop', t, -7, 1 + i * .12, 0), ('chime', t + .03, -14, 1 + i * .12, .2), ('whoosh', t, -15, 1.1, 0))], *[('pop', t, -17, .7, 0) for t in (11.05, 13.05)],
 # paint, and everybody rolls in
 ('whoosh', 15.4, -13, .8, -.5), *[('stroke', 16.2 + i * .5, -8, 1 + i * .06, (-.3, .3, -.3)[i]) for i in range(3)], *[('roll', 16.75 + i * .42, -15, .85 + i * .1, (-.4, .4, 0)[i]) for i in range(3)], ('roll', 19.45, -14, 1.05, 0), ('whoosh', 21.75, -9, .55, 0),
 # dinner
 ('roll', 22.5, -16, 1, -.5), *typing(22.95, 18, .048, -20), ('pop', 23.94, -10, 1.3, .4), ('whoosh', 24.05, -17, 1.2, .3), ('roll', 25.75, -11, .9, .5), ('land', 26.45, -14, 1.2, .1), ('pop', 26.87, -12, 1.05, 0), *[('pop', 27.42 + i * .07, -20, 1.3 + i * .15, -.1) for i in range(3)], ('key', 27.75, -9, .8, -.1), ('like2', 29.76, -9, 1, -.2), ('roll', 30.4, -13, .95, .5),
 ('rice', 27.85, 2, 1.02, .2, 1.18),
 # the wifi goes, and the music with it
 ('pop', 30.72, -15, 1.4, 0), ('off', 31.2, -5, 1, 0),
 *[c for i, t in enumerate((33, 34, 35)) for c in (('hop', t + .02, -8, 1 + i * .12, -.2), ('land', t + .62, -10, 1, -.2))], ('hop', 36.02, -5, .8, -.1), ('whoosh', 36.12, -10, 1.2, 0),
 # everybody drops in, looks up, and he lands
 ('pile', 36.86, -6, 1, -.25), ('pile', 37.12, -9, .82, .3), ('pop', 39.08, -16, .8, 0), ('riser', 39.98, -8, 1, 0), ('impact', 40, 0, .9, 0), ('land', 40, -3, .6, 0), ('whoosh', 40.12, -11, .8, 0),
 *[('pop', 40.66 + i * .06, -14, 1 + i * .14, (-.4, .1, .25, .4)[i]) for i in range(4)], ('wink', 41.86, -12, 1, .1)]
# The music: the groove, silence when the wifi dies, the groove again when he runs, and its own ending. Film second, music second, how long.
MUSIC = [(0, 0, 31.22), (32, 16, 6), (38, 38, 6)]
def main():
    names = sorted({c[0] for c in CUES}); inputs = ['-i', str(here / 'sounds/groove.mp3')] + [a for n in names for a in ('-i', str(here / f'sounds/{n}.mp3'))]; f, said, fx, seen = [], [], [], dict.fromkeys(names, 0)
    for k, n in enumerate(names): m = sum(c[0] == n for c in CUES); f.append(f'[{k + 1}:a]aformat=sample_rates=48000:channel_layouts=mono,asplit={m}' + ''.join(f'[{n}_{i}]' for i in range(m)))
    for i, c in enumerate(CUES):
        n, at, db, pitch, x = c[:5]; fast = c[5] if len(c) > 5 else 1; a, hit, b, peak = CUT[n]; q = seen[n]; seen[n] += 1; L, R = min(1, 1 - x) ** .5, min(1, 1 + x) ** .5; long = (b - a) / pitch / fast; start = max(0, at - (hit - a) / pitch / fast); gain = .5 / peak * 10 ** (db / 20)
        f.append(f'[{n}_{q}]atrim={a}:{b},asetpts=PTS-STARTPTS,asetrate={48000 * pitch:.0f},aresample=48000,atempo={fast},afade=t=in:d=0.003,afade=t=out:st={max(0, long - .05):.3f}:d=0.05,volume={gain:.4f},pan=stereo|c0={L:.3f}*c0|c1={R:.3f}*c0,adelay={round(start * 1000)}:all=1[q{i}]'); (said if n == 'rice' else fx).append(f'[q{i}]')
    f.append(f"[0:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit={len(MUSIC)}" + ''.join(f'[m{i}]' for i in range(len(MUSIC))))
    for i, (at, src, d) in enumerate(MUSIC): f.append(f'[m{i}]atrim={src}:{src + d},asetpts=PTS-STARTPTS,afade=t=in:d=0.005,afade=t=out:st={d - .03}:d=0.03,volume=.8,adelay={round(at * 1000)}:all=1[g{i}]')
    f.append(''.join(f'[g{i}]' for i in range(len(MUSIC))) + f'amix=inputs={len(MUSIC)}:normalize=0[music]'); f.append(f'{said[0]}apad=whole_dur={END},asplit[said][key]'); f.append('[music][key]sidechaincompress=threshold=0.03:ratio=6:attack=12:release=220[bed]')
    f.append(''.join(fx) + f'amix=inputs={len(fx)}:normalize=0[fx]'); f.append('[bed][said][fx]amix=inputs=3:normalize=0,aresample=48000[out]'); out = here / 'out'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *inputs, '-filter_complex', ';'.join(f), '-map', '[out]', '-t', str(END), '-c:a', 'pcm_f32le', str(out / 'raw.wav')], check=True)
    # one gain for the whole film, so the quiet moments stay quiet
    loud = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', subprocess.run(['ffmpeg', '-hide_banner', '-i', str(out / 'raw.wav'), '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr)[-1])
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(out / 'raw.wav'), '-af', f'volume={-14 - loud:.2f}dB,alimiter=limit=0.84:attack=3:release=60:level=false', '-c:a', 'pcm_s16le', str(out / 'sound.wav')], check=True)
    if (out / 'silent.mp4').exists(): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(out / 'silent.mp4'), '-i', str(out / 'sound.wav'), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', str(out / 'rocks-film.mp4')], check=True)
    print('mixed', len(CUES), 'sounds')
if __name__ == '__main__': main()
