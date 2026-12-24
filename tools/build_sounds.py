"""CC0の録音（game-sound-effects 0.2.5 / npm）を重ねて、ゲーム用の音を作る。
使い方: SFX=<パッケージの public/sounds> python3 tools/build_sounds.py"""
import os, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR, S = 44100, os.environ['SFX']
OUT = os.path.join(os.path.dirname(__file__), '..', 'sounds'); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
def load(n):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{S}/{n}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(r, np.float32).astype(float)
def pitch(x, f): return np.interp(np.arange(0, len(x) - 1, f), np.arange(len(x)), x)
def filt(x, lo=None, hi=None, o=2):
    if lo: x = sosfilt(butter(o, lo, 'highpass', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(o, hi, 'lowpass', fs=SR, output='sos'), x)
    return x
def mix(sec, *parts): # (音, 開始秒, 大きさ)
    y = np.zeros(int(sec * SR))
    for x, at, g in parts:
        i = int(at * SR); m = min(len(x), len(y) - i); y[i:i + m] += x[:m] * g
    k = min(len(y), int(.03 * SR)); y[-k:] *= np.linspace(1, 0, k)
    return y
def hall(x, sec=1.6, wet=.3, hi=3500): # 大きな会場の響き
    n = int(sec * SR); t = np.arange(n) / SR
    ir = filt(rng.normal(size=n) * np.exp(-6.9 * t / sec) * np.minimum(1, t / .012), 120, hi); ir /= np.sqrt((ir ** 2).sum())
    return mix(len(x) / SR + sec, (x, 0, 1), (fftconvolve(x, ir), 0, wet))
def env(sec, pts): t = np.arange(int(sec * SR)) / SR; return np.interp(t, *zip(*pts))
def save(name, x, peak=.9, kb=80, fade=.02):
    k = int(fade * SR)
    if k: x = x.copy(); x[-k:] *= np.linspace(1, 0, k)
    x = np.tanh(x / np.abs(x).max() * 1.15) / np.tanh(1.15) * peak
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', f'{kb}k', '-map_metadata', '-1', f'{OUT}/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
def loop(x, sec, cross=1.0): # つなぎ目の聞こえない繰り返し
    n, c = int(sec * SR), int(cross * SR); w = np.sqrt(np.linspace(0, 1, c)); y = x[:n].copy()
    y[:c] = x[:c] * w + x[n:n + c] * w[::-1]; return y

O = 'opengameart/'
crowd, clap, br = load(O + 'crowd-1')[:int(14.3 * SR)], load(O + 'applause-1')[int(.6 * SR):int(14.5 * SR)], load(O + 'breath-3')
roll = lambda x, s: np.roll(x, int(s * SR))
def people(fs, seed): # 声の高さと時間をずらして人数を増やす
    r = np.random.default_rng(seed); L = int(13.5 * SR)
    return sum(np.resize(roll(pitch(crowd, f), r.uniform(0, 12)), L) for f in fs) / np.sqrt(len(fs))

murmur = filt(people([.62, .7, .76, .82], 1), 130, 1500)
save('crowd', loop(hall(murmur, 1.4, .5, 1800), 10), .6, 64, 0)

many = people([.6, .68, .74, .8, .87, .95, 1.05], 2)
def cheer(sec, pts, claps): return hall(mix(sec, (filt(many, 160, 5200) * 1, 0, 1), (filt(np.resize(clap, int(13 * SR)), 300, 7000), 0, claps), (np.resize(roll(pitch(clap, 1.13), 5), int(13 * SR)), 0, claps * .8)) * env(sec, pts), 1.5, .45)
save('cheer', cheer(7, [(0, 0), (.09, .8), (.5, 1), (2.6, .85), (4.6, .45), (7, 0)], 1.5), .95, 96)
save('burst', cheer(2.2, [(0, 0), (.06, .9), (.45, .8), (2.2, 0)], .25), .9, 80)
low = filt(people([.52, .57, .62, .68, .74], 3), 140, 1100)
save('gasp', hall(low[:int(1.9 * SR)] * env(1.9, [(0, 0), (.16, 1), (.5, .75), (1.9, 0)]), 1.2, .5, 1800), .85, 64)

def grains(seg, sec): # 録音した息の一部をつないで、好きな長さの息にする
    g = int(.16 * SR); y = np.zeros(int((sec + .5) * SR)); w = np.hanning(g)
    for i in range(0, len(y) - g, g // 4): k = rng.integers(0, len(seg) - g); y[i:i + g] += seg[k:k + g] * w
    return y
a = lambda s, e: br[int(s * SR):int(e * SR)]
save('breath_out', loop(filt(grains(pitch(a(.15, .52), .82), 3), 160, 4200), 3, .3), .8, 64, 0)
save('breath_in', loop(filt(grains(pitch(a(.62, .95), .95), 3), 300, 5200), 3, .3), .8, 64, 0)

P = lambda i: load(f'impact-sounds/impactPunch_heavy_00{i}'); Q = lambda i: load(f'impact-sounds/impactSoft_heavy_00{i}')
G = lambda i: load(O + f'ground_slam-{i}'); slap = load(O + 'slap-1')
save('fist_l', hall(mix(.5, (P(0), 0, .9), (Q(1), 0, .7), (filt(G(5), 500), 0, .55)), .5, .12), .95, 80)
save('fist_r', hall(mix(.5, (pitch(P(3), 1.14), 0, .9), (pitch(Q(2), 1.12), 0, .7), (filt(G(2), 600), 0, .55)), .5, .12), .95, 80)
save('both', hall(mix(.9, (pitch(P(1), .8), 0, 1), (pitch(Q(0), .75), 0, 1), (G(4), .01, .6)), 1.2, .35, 1500), .95, 80)
def crash(size): return hall(mix(1.3, (filt(slap, 400), 0, .9), (filt(pitch(slap, .8), 300), .012, .8), (P(2), 0, 1), (pitch(P(4), .62), .004, 1.1), (pitch(Q(3), .55), .006, 1.4 * size), (pitch(G(1), .8), .02, .7 * size)), 1.9 * size, .5 * size, 2200)
save('impact_big', crash(1.2), 1, 96); save('impact', crash(.75), .95, 80)
save('thud', hall(mix(.9, (pitch(Q(4), .7), 0, 1), (pitch(P(0), .7), 0, .7), (G(3), 0, .5)), .9, .3, 1500), .95, 80)
save('kick', mix(.35, (filt(pitch(G(2), .8), 200), 0, 1), (P(3), 0, .5)), .9, 64)

# 拍子木：樫の角棒2本。高く短い響きが重なり、会場に抜ける
def ki(f0):
    t = np.arange(int(.5 * SR)) / SR; y = np.zeros_like(t)
    for r, g, d in [(1, 1, .055), (1.035, .7, .045), (2.12, .5, .024), (2.78, .55, .018), (4.3, .3, .009), (.52, .22, .03)]:
        y += g * np.sin(2 * np.pi * f0 * r * t + rng.uniform(0, 6)) * np.exp(-t / d)
    y += rng.normal(size=len(t)) * np.exp(-t / .0016) * 1.3
    return y * np.minimum(1, t / .0002)
save('ki', hall(mix(.6, (ki(1480), 0, 1), (ki(1545), .003, .5)), 1.7, .38, 5000), .9, 96)
