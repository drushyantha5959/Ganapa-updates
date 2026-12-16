"""Synthesised sound design for the stretched Signal Run reel.
Every effect is generated here (no third-party samples). Events are written in
film time and placed on the output timeline through the same warp as film.js.
Usage: python3 sound/make_sound.py [voiceover.wav]   -> sound/mix.wav (music.mp3 via ffmpeg)
"""
import json, sys, numpy as np
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
SR = 48000
timing = json.loads((ROOT / 'timing.json').read_text())
DUR = timing['duration']
KT = np.array([k[0] for k in timing['keys']], float)
KV = np.array([k[1] for k in timing['keys']], float)
rng = np.random.default_rng(819)

# ---- same monotone cubic as film.js, then numeric inverse (film -> output)
d = np.diff(KV) / np.diff(KT)
m = np.empty(len(KT)); m[0] = d[0]; m[-1] = d[-1]
for i in range(1, len(KT) - 1):
    m[i] = 0 if d[i-1] * d[i] <= 0 else (d[i-1] + d[i]) / 2
for i in range(len(d)):
    if d[i] == 0: m[i] = m[i+1] = 0; continue
    a, b = m[i] / d[i], m[i+1] / d[i]; h = a*a + b*b
    if h > 9: k = 3 / np.sqrt(h); m[i] = k*a*d[i]; m[i+1] = k*b*d[i]
def warp(T):
    T = np.clip(T, 0, DUR); i = np.clip(np.searchsorted(KT, T, 'right') - 1, 0, len(KT) - 2)
    h = KT[i+1] - KT[i]; s = (T - KT[i]) / h; s2, s3 = s*s, s*s*s
    return (2*s3-3*s2+1)*KV[i] + (s3-2*s2+s)*h*m[i] + (-2*s3+3*s2)*KV[i+1] + (s3-s2)*h*m[i+1]
grid = np.linspace(0, DUR, 300001); fgrid = warp(grid)
def out(t):  # film time -> output seconds
    return float(np.interp(t, fgrid, grid))

N = int(DUR * SR) + SR
L = np.zeros(N); R = np.zeros(N)            # effects bus
ML = np.zeros(N); MR = np.zeros(N)          # music bus
def tt(n): return np.arange(n) / SR
def place(sig, T, gain=1.0, pan=0.0, bus='fx'):
    i = int(T * SR)
    if i < 0: sig = sig[-i:]; i = 0
    n = min(len(sig), N - i)
    if n <= 0: return
    l, r = (L, R) if bus == 'fx' else (ML, MR)
    l[i:i+n] += sig[:n] * gain * np.sqrt(0.5 * (1 - pan))
    r[i:i+n] += sig[:n] * gain * np.sqrt(0.5 * (1 + pan))
def onepole(x, fc):
    """time-varying one-pole lowpass; fc may be array"""
    fc = np.broadcast_to(np.asarray(fc, float), x.shape)
    a = np.exp(-2*np.pi*fc/SR); y = np.empty_like(x); z = 0.0
    for i in range(len(x)): z = (1-a[i])*x[i] + a[i]*z; y[i] = z
    return y
def hp(x, fc): return x - onepole(x, fc)
def noise(n): return rng.standard_normal(n)
def env(n, a, r_):  # attack/decay envelope in seconds
    t = tt(n); return np.minimum(1, t/max(a, 1e-4)) * np.exp(-t/max(r_, 1e-4))
def sweep_sine(f0, f1, dur, curve=3.0):
    t = tt(int(dur*SR)); f = f1 + (f0 - f1) * np.exp(-t*curve/dur*3)
    return np.sin(2*np.pi*np.cumsum(f)/SR)

# ---- effect recipes
def boom(dur=2.2, f0=110, f1=34, weight=1.0):
    s = sweep_sine(f0, f1, dur) * env(int(dur*SR), .004, dur/4.5)
    click = hp(noise(int(.03*SR)), 1500) * env(int(.03*SR), .0005, .006)
    s[:len(click)] += click * .5
    return np.tanh(s * 1.6 * weight) * .9
def tv_hit():
    n = int(.9*SR); thud = sweep_sine(150, 55, .9, 4) * env(n, .002, .12)
    st = hp(noise(int(.16*SR)), 2500) * env(int(.16*SR), .001, .05) * .45
    buzz = np.sign(np.sin(2*np.pi*120*tt(int(.12*SR)))) * env(int(.12*SR), .001, .04) * .12
    thud[:len(st)] += st; thud[:len(buzz)] += buzz
    return np.tanh(thud * 1.4)
def whoosh(dur=.6, up=True, bright=3500):
    n = int(dur*SR); t = tt(n)/dur
    fc = 300 + bright * (np.sin(np.pi*t) ** 2 if up is None else (t**2 if up else (1-t)**2))
    e = np.sin(np.pi * np.clip(t, 0, 1)) ** 1.5 if up is None else (t**2.2 if up else (1-t)**1.2)
    return onepole(noise(n), fc) * e * 2.2
def riser(dur=1.5):
    n = int(dur*SR); t = tt(n)/dur
    tone = np.sin(2*np.pi*np.cumsum(180 + 900*t**2)/SR) * .25
    return (onepole(noise(n), 400 + 6000*t**2) * 1.6 + tone) * t**2.5
def glitch(dur=.25):
    n = int(dur*SR); x = np.zeros(n); pos = 0
    while pos < n:
        seg = min(n - pos, int(rng.uniform(.008, .03)*SR)); f = rng.choice([80, 160, 440, 1250, 2600])
        x[pos:pos+seg] = np.sign(np.sin(2*np.pi*f*tt(seg))) * rng.uniform(.2, .7) * (rng.random() > .25)
        pos += seg
    return x * env(n, .001, dur/2)
def crackle(dur):
    n = int(dur*SR); x = np.zeros(n)
    for _ in range(int(dur*140)):
        i = rng.integers(0, n - 600); k = rng.integers(40, 500)
        x[i:i+k] += noise(k) * np.exp(-np.arange(k)/(k/4)) * rng.uniform(.3, 1)
    hum = sum(np.sin(2*np.pi*60*h*tt(n))/h for h in (1, 2, 3, 5)) * .18
    sw = np.clip(np.linspace(0, 1.4, n), 0, 1)
    return (hp(x, 1200)*.7 + hum*(.6+.4*np.sin(2*np.pi*7*tt(n)))) * sw
def phone_buzz():
    seg = []
    for _ in range(2):
        n = int(.38*SR); b = np.sin(2*np.pi*170*tt(n)) * (np.sin(2*np.pi*35*tt(n)) > 0) * env(n, .01, .5)
        seg += [b, np.zeros(int(.12*SR))]
    ring = np.concatenate(seg); n = len(ring)
    chirp = (np.sin(2*np.pi*1320*tt(n)) + .6*np.sin(2*np.pi*1650*tt(n))) * (np.sin(2*np.pi*12*tt(n)) > 0) * .25
    return (ring*.8 + chirp) * np.minimum(1, tt(n)/.01)
def clicks(dur, rate=18):
    n = int(dur*SR); x = np.zeros(n)
    for k in np.arange(0, dur, 1/rate):
        i = int(k*SR); c = hp(noise(240), 2000) * np.exp(-np.arange(240)/30)
        x[i:i+240] += c[:max(0, min(240, n-i))]
    return x * .5
def clunk():
    n = int(1.2*SR); s = sweep_sine(220, 70, 1.2, 5) * env(n, .001, .09)
    ping = np.sin(2*np.pi*1870*tt(n)) * env(n, .001, .35) * .12
    return np.tanh((s + ping) * 1.5)
def sub_kick():
    return np.tanh(sweep_sine(90, 42, .7, 4) * env(int(.7*SR), .002, .22) * 2.2)
def shimmer(dur=3.0):
    n = int(dur*SR); t = tt(n)
    x = sum(np.sin(2*np.pi*f*t + rng.uniform(0, 6)) for f in (587.3, 880, 1174.7, 1318.5)) / 4
    return x * env(n, .4, dur/2.5) * .35
def reverse_swell(dur=1.2):
    x = onepole(noise(int(dur*SR)), 2500) * np.linspace(0, 1, int(dur*SR))**3 * 1.8
    return x

# ---- event timeline (film times)
land = [.099, .554, .923, 1.239, 1.493]
for i, f in enumerate(land):
    T = out(f); pan = [-.5, .5, -.4, .4, 0][i]
    place(whoosh(.35, True, 2500), T - .35, .5, pan)
    place(tv_hit(), T, 1.0 if i == 4 else .8, pan)
place(boom(2.4, 120, 32), out(1.493), .6)                     # ಧಮ್ಕಿ! weight
place(riser(out(2.539) - out(1.98)), out(1.98), .55)            # into the dive
place(whoosh(.7, None, 5000), out(2.42), .9)
place(boom(2.0, 95, 30), out(2.56), .75)
G = [2.685, 3.588, 4.307, 5.17]
for j, f in enumerate(G):
    T = out(f)
    place(whoosh(1.0, None, 4200), T - .55, .7, [-.3, .3, -.3, .3][j])
    place(glitch(.18), T - .05, .25)
    place(clunk(), T + .05, .45)
place(phone_buzz(), out(2.685) - .2, .5, .2)                   # ಫೋನ್ ಮಾಡಿ
place(boom(2.6, 130, 30, 1.2), out(3.588), .95)                # ಹೆದರೋ ಮಗ ಅಲ್ಲ
place(tv_hit(), out(4.307), .7)                                # ಹೆದರಿಸಿ
place(glitch(.4), out(5.086) - .1, .45)
place(whoosh(.8, False, 3000), out(5.41), .8)                  # cut to the TV
place(glitch(.3), out(5.72) - .1, .4)
place(boom(2.8, 120, 28, 1.3), out(5.90), 1.0)                 # ಸತ್ಯ
place(whoosh(1.0, None, 1800), out(5.75), .5)                  # shell flies apart
place(crackle(out(7.336) - out(6.065)), out(6.065), .55)
place(reverse_swell(1.1), out(7.321) - 1.1, .8)
place(boom(3.0, 150, 30, 1.4), out(7.321), 1.0)                # white flash
place(clicks(out(8.56) - out(7.4)), out(7.4), .35, -.2)        # film camera reels
place(whoosh(.7, None, 2500), out(8.6), .6)                    # camera drops away
for k in range(3): place(clunk(), out(8.665 + k*.05), .55, [-.4, 0, .4][k])
place(boom(2.2, 100, 32, 1.1), out(8.823), .9)                 # ಅಸಲಿ ಆಟ lights blaze
place(whoosh(.6, True, 4500), out(9.316) - .6, .8)
place(reverse_swell(.6), out(9.316) - .6, .5)
place(boom(1.6, 140, 36), out(9.316), .8)
for f in (9.49, 9.8, 10.07): place(sub_kick(), out(f), 1.0)    # ಶುರು! speaker pulses
place(boom(3.5, 90, 26, 1.4), out(10.40), 1.0)                 # GANAPA DECODES lands
place(shimmer(4.0), out(10.40), .8)
for i, f in enumerate([10.676, 10.948, 11.205, 11.477]):
    place(tv_hit(), out(f), .85, [-.35, .35, -.35, .35][i])
place(boom(4.5, 80, 24, 1.2), out(11.6), .7)
place(shimmer(5.0), out(11.6), .6)

# ---- music bed: dark drone + pulse, follows the acts, hard stop at the cut
t = tt(N)
def curve(points):
    xs, ys = zip(*points); return np.interp(t, xs, ys)
cut = out(10.306)
lvl = curve([(0, .35), (out(2.5), .5), (out(2.6), .75), (out(5.4), .8), (out(5.45), .55), (out(7.3), .9),
             (out(7.35), .6), (cut - .05, .85), (cut, 0), (out(10.40), 0), (out(10.42), .55), (DUR - 2, .5), (DUR, 0)])
root = 73.42  # D2
saw = sum(np.sin(2*np.pi*root*h*t*(1 + .0015*(h % 2)))/h for h in range(1, 9))
fifth = sum(np.sin(2*np.pi*root*1.5*h*t)/h for h in range(1, 5)) * .4
drone = onepole((saw + fifth) * .25, 250 + 180*np.sin(2*np.pi*.08*t)**2) + np.sin(2*np.pi*root/2*t)*.35
place(drone * lvl, 0, .55, 0, 'music')
beat = 60/96
for T in np.arange(out(2.6), cut - .2, beat):
    place(sub_kick(), T, .45, 0, 'music')
    if T > out(7.35): place(hp(noise(1600), 6000) * np.exp(-np.arange(1600)/250) * .25, T + beat/2, 1, .3, 'music')
# final chord
n = int((DUR - out(10.42))*SR)
chord = sum(np.sin(2*np.pi*f*tt(n)) for f in (73.42, 110, 146.83, 220, 293.66)) / 5
place(onepole(chord, 900) * env(n, 1.2, 6) * 1.2, out(10.42), .5, 0, 'music')

# ---- simple room on the effects bus
ir_n = int(1.6*SR); ir = noise(ir_n) * np.exp(-tt(ir_n)/.35); ir /= np.abs(ir).sum() / 6
def conv(x): F = int(2**np.ceil(np.log2(len(x) + ir_n))); return np.fft.irfft(np.fft.rfft(x, F) * np.fft.rfft(ir, F), F)[:len(x)]
L = L + conv(L) * .18; R = R + conv(R) * .18

mix = np.stack([L*.8 + ML, R*.8 + MR], 1)[:int(DUR*SR)]
# hard cut to near-silence at the brand reveal gap
g = np.ones(len(mix)); a, b = int(cut*SR), int((out(10.40) - .02)*SR); g[a:b] = .05
mix *= g[:, None]
mix = np.tanh(mix / max(1e-9, np.abs(mix).max()) * 1.3) * .89
import wave
with wave.open(str(ROOT / 'sound' / 'sfx-bed.wav'), 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
print('wrote sound/sfx-bed.wav', round(len(mix)/SR, 2), 's; cut at', round(cut, 2), 's')
for name, f in [('hook hits', land), ('gates', G), ('ಸತ್ಯ', [5.9]), ('flash', [7.321]), ('ಅಸಲಿ ಆಟ', [8.823]), ('rack', [10.4, 10.676, 11.477])]:
    print(name, [round(out(x), 2) for x in f])
