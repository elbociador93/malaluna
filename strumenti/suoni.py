# Crea ululato, vento, campana e altri suoni d'ambiente. Uso: python3 suoni.py <cartella di uscita>
import numpy as np, soundfile as sf, subprocess, sys
from scipy.signal import butter, sosfilt, fftconvolve
R = 32000; rng = np.random.default_rng(7); out = sys.argv[1]
t_ = lambda s: np.arange(int(R * s)) / R
filt = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], 'band', fs=R, output='sos'), x)
def eco(x, s=2.2, q=.35):
    h = rng.normal(size=int(R * s)) * np.exp(-t_(s) * 3.2); h = filt(h, 200, 3500); h /= np.sqrt((h ** 2).sum())
    y = np.concatenate([x, np.zeros(len(h))]); w = fftconvolve(x, h); y[:len(w)] += q * w[:len(y)]; return y
def ulula(f, d, fase=0):
    t = t_(d); u = t / d
    p = np.interp(u, [0, .12, .22, .6, .8, 1], [.62, .85, 1.02, 1, .93, .62]) * f * (1 + .008 * np.sin(2 * np.pi * 5.2 * t + fase) * np.clip(u * 3, 0, 1))
    ph = 2 * np.pi * np.cumsum(p) / R; am = np.interp(u, [0, .1, .3, .7, 1], [0, .6, 1, .85, 0])
    x = sum(a * np.sin(k * ph) for k, a in [(1, 1), (2, .34), (3, .16), (4, .05), (5, .03)])
    return am * (x + .10 * filt(rng.normal(size=len(t)), 500, 1800) * 3)
def salva(n, x, vol=.85, br='56k'):
    f = min(800, len(x) // 4); 
    if n != 'vento': x[-f:] *= np.linspace(1, 0, f)
    sf.write('/tmp/s.wav', x / np.abs(x).max() * vol, R); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', '/tmp/s.wav', '-ac', '1', '-b:a', br, f'{out}/{n}.mp3'], check=True)
a = np.zeros(int(R * 6.2))
for s, f, d, v in [(0, 415, 3.4, 1), (1.7, 520, 2.8, .45), (2.6, 350, 3.2, .4)]:
    w = ulula(f, d, s); i = int(s * R); a[i:i + len(w)] += v * w[:len(a) - i]
salva('sulupo', eco(a, 2.6, .55))
t = t_(24); n = rng.normal(size=len(t)); g = .55 + .3 * np.sin(2 * np.pi * t / 12) + .15 * np.sin(2 * np.pi * t / 8 + 1)
v = filt(n, 180, 520) * g + .35 * filt(n, 700, 1100) * np.clip(np.sin(2 * np.pi * t / 6), 0, 1) ** 2
k = R; v[:k] = v[:k] * np.linspace(0, 1, k) + v[-k:] * np.linspace(1, 0, k); salva('vento', v[:-k], .5, '40k')
def campana(f, d=4): t = t_(d); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * c) for r, a, c in [(.5, .5, .8), (1, 1, 1.1), (1.19, .6, 1.5), (1.5, .4, 1.9), (2, .5, 2.4), (2.74, .25, 3.6), (4.1, .12, 6)])
b = np.zeros(int(R * 6)); [np.add.at(b, np.arange(int(s * R), int(s * R) + len(campana(330))), campana(330) * q) for s, q in [(0, 1), (1.5, .9)]]; salva('campana', eco(b, 1.5, .2))
def tonfo(f=70, d=.35): t = t_(d); return np.sin(2 * np.pi * (f * t + 18 * (1 - np.exp(-t * 30)) / 30 * 3)) * np.exp(-t * 13)
c = np.zeros(int(R * 1)); [np.add.at(c, np.arange(int(s * R), int(s * R) + int(R * .35)), tonfo(85) * q + .25 * filt(rng.normal(size=int(R * .35)), 150, 500) * np.exp(-t_(.35) * 40) * q) for s, q in [(0, 1), (.22, .7)]]; salva('cuore', c, .95)
t = t_(.5); w = filt(rng.normal(size=len(t)), 300, 1500) * np.exp(-t * 28) + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 22) * .8; salva('legno', eco(w, .5, .15), .9)
t = t_(1.6); s = rng.normal(size=len(t)) * np.exp(-t * 9); s = filt(s, 60, 4000) + tonfo(60, 1.6); salva('sparo', eco(s, 3, .7), .95)
t = t_(2.6); z = filt(rng.normal(size=len(t)), 600, 2600) * np.sin(np.pi * t / 2.6) ** 2 + .25 * np.sin(2 * np.pi * np.cumsum(620 + 60 * np.sin(2 * np.pi * 3 * t)) / R) * np.sin(np.pi * t / 2.6) ** 3; salva('spiriti', eco(z, 2, .6), .75)
