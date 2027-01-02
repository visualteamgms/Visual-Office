"""Original sound: every effect and the score are synthesised here (numpy), so there is nothing to license."""
import json, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
def rs(seed): return np.random.default_rng(seed)
def tt(d): return np.arange(int(d * SR)) / SR
def filt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output="sos"), x, axis=0)
def env(d, a=0.005, p=4.0): t = tt(d); return np.minimum(1, t / a) * np.exp(-p * t / d * 1.6)
def noise(d, r): return r.standard_normal(int(d * SR))
def fade(x, a=0.05, b=0.25):
    n, m = int(a * SR), int(b * SR); x = x.copy(); n = min(n, len(x)); m = min(m, len(x))
    x[:n] *= np.linspace(0, 1, n)[:, None] if x.ndim == 2 else np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m)[:, None] if x.ndim == 2 else np.linspace(1, 0, m); return x
def stereo(x, pan=0.0): return np.stack([x * np.sqrt((1 - pan) / 2), x * np.sqrt((1 + pan) / 2)], 1) * 1.2
def wide(f, d, r): return np.stack([f(d, r), f(d, r)], 1)
def slowmod(d, r, rate, lo, hi):
    n = int(d * rate) + 3; return np.interp(np.arange(int(d * SR)) / SR * rate, np.arange(n), r.uniform(lo, hi, n))
def reverb(x, d=1.8, damp=4500, wet=0.3, seed=0, pre=0.012):
    r = rs(seed); n = int(d * SR); ir = r.standard_normal((n, 2)) * np.exp(-6.5 * np.arange(n) / n)[:, None]; ir = filt(ir, "lp", damp, 1); ir = filt(ir, "hp", 130, 1); ir /= np.sqrt((ir ** 2).sum(0)); ir = np.vstack([np.zeros((int(pre * SR), 2)), ir])
    if x.ndim == 1: x = stereo(x)
    y = np.vstack([x, np.zeros((len(ir), 2))]); w = np.stack([fftconvolve(x[:, c], ir[:, c])[:len(y)] for c in (0, 1)], 1); y[:len(w)] += w * wet; return y
def sat(x, k=1.5): return np.tanh(x * k) / np.tanh(k)
def nrm(x, p=0.9): return x / (np.abs(x).max() + 1e-9) * p

def boom(d, r, f0, f1, crack=1.0, body=1.0, lp=900):
    t = tt(d); ph = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 14)) / SR; sub = np.sin(ph) * np.exp(-t * 3.2 / d * 1.5)
    rumble = filt(noise(d, r), "lp", lp) * np.exp(-t * 4.2 / d) * 3; cr = filt(noise(d, r), "hp", 1400) * np.exp(-t * 55) * crack
    return sat(sub * body + rumble * 0.9 + cr, 2.2)
def cannon(c, r): return nrm(reverb(np.concatenate([boom(2.2, r, 170, 38, 1.3), np.zeros(10)]), 2.4, 2600, 0.5, 1))
def explosion(c, r): return nrm(reverb(boom(2.4, r, 120, 30, 0.8, 1, 1500) + filt(noise(2.4, r), "bp", [300, 2600]) * np.exp(-tt(2.4) * 4) * 0.5, 2.2, 3200, 0.4, 2))
def explosion_far(c, r): return nrm(reverb(filt(boom(2.2, r, 90, 32, 0.1), "lp", 420), 2.8, 900, 0.8, 3), 0.7)
def impact(c, r): t = tt(2.4); return nrm(reverb(np.sin(2 * np.pi * np.cumsum(34 + 70 * np.exp(-t * 18)) / SR) * np.exp(-t * 2.4) + filt(noise(2.4, r), "lp", 260) * np.exp(-t * 9) * 2 + filt(noise(2.4, r), "bp", [900, 3000]) * np.exp(-t * 60) * .5, 2.6, 1800, 0.35, 4))
def door_slam(c, r): t = tt(1.4); return nrm(reverb(sat(np.sin(2 * np.pi * 62 * t) * np.exp(-t * 11) + filt(noise(1.4, r), "bp", [90, 900]) * np.exp(-t * 17) * 3 + filt(noise(1.4, r), "bp", [1200, 3600]) * np.exp(-t * 70), 2), 1.9, 2600, 0.45, 5))
def bar_drop(c, r):
    y = np.zeros(int(1.1 * SR));
    for k, g in ((0, 1), (0.09, .5), (0.15, .25)):
        t = tt(0.5); h = sum(a * np.sin(2 * np.pi * f * t + f) * np.exp(-t * q) for f, a, q in ((185, 1, 22), (412, .7, 30), (930, .4, 45))) + filt(noise(.5, r), "bp", [200, 2500]) * np.exp(-t * 60); i = int(k * SR); y[i:i + len(h)] += h * g
    return nrm(reverb(y, 1.5, 3000, 0.35, 6), .8)
def door_creak(c, r):
    d = min(1.0, c["dur"]); t = tt(d); f = 95 + 60 * t / d + 14 * np.sin(2 * np.pi * 3.1 * t) + slowmod(d, r, 18, -10, 10); ph = np.cumsum(f) / SR; pulse = np.exp(-((ph % 1) * 9)); y = sum(filt(pulse, "bp", [a, a * 1.25]) * g for a, g in ((420, 1), (910, .8), (1750, .5), (2900, .25))); y *= slowmod(d, r, 9, .35, 1); return fade(nrm(reverb(y + filt(noise(d, r), "lp", 200) * .3, 1.4, 3500, .4, 7), .6), .05, .4)
def tickf(r, hi=True): t = tt(0.09); f = 2900 if hi else 2150; return (np.sin(2 * np.pi * f * t) * np.exp(-t * 170) + .6 * np.sin(2 * np.pi * f * 1.51 * t) * np.exp(-t * 240) + filt(noise(.09, r), "hp", 3000) * np.exp(-t * 420) * .7 + .5 * np.sin(2 * np.pi * 420 * t) * np.exp(-t * 90))
def seq(d, times, gen, r, rv=(1.0, 4000, .18)):
    y = np.zeros(int((d + 1) * SR))
    for i, (t, g) in enumerate(times): h = gen(i) * g; a = int(t * SR); b = min(len(y), a + len(h)); y[a:b] += h[:b - a]
    return reverb(y, *rv, 8)
def ticks(c, r): d = c["dur"] - .3; return nrm(seq(d, [(k * .5, 1) for k in range(int(d / .5) + 1)], lambda i: tickf(r, i % 2 == 0), r), .8)
def clock_fast(c, r):
    d = c["dur"] - .3; ts, t = [], 0
    while t < d: ts.append((t, .8)); t += max(.035, .16 * (1 - t / d))
    return nrm(seq(d, ts, lambda i: tickf(r, i % 2 == 0), r, (.7, 5000, .15)), .7)
def bell(f, d, r, parts=((.5, .5, 1), (1, 1, 1.2), (1.19, .6, 1.5), (1.5, .45, 1.7), (2, .5, 2.2), (2.74, .3, 3), (3.76, .2, 4))): t = tt(d); return sum(a * np.sin(2 * np.pi * f * p * t + p) * np.exp(-t * q * 3 / d * 1.4) for p, a, q in parts) * np.minimum(1, t / .002)
def toll(c, r): return nrm(reverb(bell(146.8, 3.4, r), 3, 3200, .5, 9), .8)
def chime(c, r): return nrm(reverb(bell(880, 1.5, r), 1.8, 6000, .4, 10), .6)
def school_bell(c, r):
    y = np.zeros(int(1.3 * SR))
    for k in range(9): h = bell(1480, .5, r); i = int(k * .085 * SR); y[i:i + len(h)] += h * (1 if k % 2 else .8)
    return fade(nrm(reverb(y, 1.3, 6000, .3, 11), .6), .01, .5)
def waves(c, r):
    d = c["dur"] + .3
    def ch(d, r): return filt(noise(d, r), "bp", [120, 900]) * slowmod(d, r, .7, .35, 1) + filt(noise(d, r), "bp", [1200, 5200]) * slowmod(d, r, .8, .0, .28)
    return fade(nrm(wide(ch, d, r), .45), .25, .4)
def wind(c, r):
    d = c["dur"] + .3
    def ch(d, r):
        a, b, m = filt(noise(d, r), "bp", [180, 420]), filt(noise(d, r), "bp", [480, 900]), slowmod(d, r, 1.1, 0, 1); return a * (1 - .6 * m) + b * m * .7
    return fade(nrm(wide(ch, d, r), .4), .3, .5)
def fire(c, r):
    d = c["dur"] + .3; y = filt(noise(d, r), "bp", [90, 420]) * slowmod(d, r, 5, .5, 1) * .7
    for _ in range(int(d * 22)): i = int(r.uniform(0, d - .03) * SR); n = int(r.uniform(.002, .012) * SR); y[i:i + n] += r.standard_normal(n) * np.linspace(1, 0, n) * r.uniform(.5, 3)
    return fade(nrm(reverb(y, .8, 5000, .15, 12), .5), .2, .4)
def engine(c, r): d = c["dur"] + .2; t = tt(d); y = filt(noise(d, r), "lp", 160) * (.5 + .5 * np.sin(2 * np.pi * 2.6 * t)) ** 2 * 4 + np.sin(2 * np.pi * 41 * t) * .3; return fade(nrm(stereo(y), .6), .3, .4)
def ship_horn(c, r): d = 1.7; t = tt(d); y = sum(np.sin(2 * np.pi * f * t * k + k) / k ** 1.1 for f in (92, 115.5) for k in range(1, 9)) * np.minimum(1, t / .16) * np.minimum(1, (d - t) / .4); return nrm(reverb(filt(y + filt(noise(d, r), "bp", [300, 1200]) * .5 * np.minimum(1, t / .16) * np.minimum(1, (d - t) / .4), "lp", 900), 3, 1500, .8, 13), .6)
def gulls(c, r):
    y = np.zeros(int(2.6 * SR))
    for k in (0, .32, .6, 1.5, 1.75): d = .24; t = tt(d); f = 1500 + 700 * np.sin(np.pi * t / d) - 400 * t / d; h = np.sin(2 * np.pi * np.cumsum(f) / SR + 1.6 * np.sin(2 * np.pi * np.cumsum(f * .5) / SR)) * np.sin(np.pi * t / d) ** .7; i = int(k * SR); y[i:i + len(h)] += h * r.uniform(.4, 1)
    return nrm(reverb(y, 2.2, 3500, .8, 14), .4)
def whoosh(c, r):
    d = .55; t = tt(d); u = t / d; bands = [(250, 700), (700, 1800), (1800, 5200)]; y = sum(filt(noise(d, r), "bp", b) * np.exp(-((u - m) / .17) ** 2) for b, m in zip(bands, (.36, .5, .6))); p = np.clip((u - .5) * 1.7, -.95, .95); return nrm(np.stack([y * np.sqrt((1 - p) / 2), y * np.sqrt((1 + p) / 2)], 1), .7)
def riser(c, r, d=1.5): d = min(d, c["dur"]); t = tt(d); u = t / d; y = filt(noise(d, r), "hp", 900) * u ** 2.6 * .5 + sum(np.sin(2 * np.pi * np.cumsum(f * (1 + .7 * u ** 2)) / SR) for f in (220, 233, 331)) * u ** 2 * .22; return fade(nrm(stereo(y), .55), .05, .03)
def riser_short(c, r): return riser(c, r, .7)
def globe_spin(c, r): d = 1.7; t = tt(d); u = t / d; y = filt(noise(d, r), "bp", [260, 900]) * (1 - u) ** 1.6 * (.6 + .4 * np.sin(2 * np.pi * np.cumsum(11 * (1 - u) ** 1.3) / SR)); return nrm(stereo(y), .5)
# --- football: everything synthesised, kept rounder and quieter than the narrator
def ball_kick(c, r):
    t = tt(.5); y = np.sin(2 * np.pi * np.cumsum(88 + 150 * np.exp(-t * 55)) / SR) * np.exp(-t * 17) + filt(noise(.5, r), "bp", [500, 2100]) * np.exp(-t * 85) * 1.1 + filt(noise(.5, r), "lp", 420) * np.exp(-t * 32) * 1.3
    return nrm(reverb(y, .7, 3600, .12, 61), .75)
def net_swish(c, r):
    d = .75; t = tt(d); y = filt(noise(d, r), "bp", [1700, 7800]) * np.exp(-((t - .05) / .05) ** 2) + filt(noise(d, r), "bp", [1100, 5200]) * np.exp(-((t - .17) / .11) ** 2) * slowmod(d, r, 60, .25, 1) * .6 + filt(noise(d, r), "bp", [150, 500]) * np.exp(-t * 14) * .5
    return nrm(reverb(y, .7, 6500, .14, 62), .6)
def stadium_bed(c, r):
    """Far-off crowd: many soft vowels drifting over filtered air."""
    d = c["dur"] + .2; t = tt(d); y = wide(lambda d, r: filt(noise(d, r), "bp", [240, 900]) * slowmod(d, r, 2.2, .55, 1) + filt(noise(d, r), "bp", [900, 2400]) * slowmod(d, r, 5, .1, .45) * .6, d, r)
    for _ in range(int(9 * d)): q = r.uniform(.18, .5); u = tt(q); f = r.uniform(190, 430); v = np.sin(2 * np.pi * f * (u + .012 * np.sin(u * 30))) * np.sin(np.pi * u / q) ** 2 * r.uniform(.03, .12); a = int(r.uniform(0, max(.01, d - q)) * SR); e = stereo(v, r.uniform(-.8, .8)); y[a:a + len(e)] += e[:len(y) - a]
    return fade(nrm(filt(y, "lp", 2600, 1), .5), .12, .25)
def crowd_gasp(c, r):
    d = 1.5; t = tt(d); g = np.minimum(1, t / .14) * np.exp(-np.maximum(0, t - .22) * 3.2); y = wide(lambda d, r: sum(filt(noise(d, r), "bp", b) * k for b, k in (([380, 640], 1.2), ([900, 1300], .6), ([2200, 3000], .2))), d, r) * g[:, None]
    for _ in range(26): f = r.uniform(170, 380); v = (2 * ((f * t + .004 * np.sin(t * 31) * f) % 1) - 1) * np.minimum(1, t / r.uniform(.08, .25)) * np.exp(-t * r.uniform(2.4, 4)); y += stereo(filt(v, "bp", [350, 1100], 1), r.uniform(-.8, .8)) * .05
    return nrm(reverb(y, 1.6, 2600, .4, 63), .6)
def ref_whistle(c, r):
    def one(d): t = tt(d); w = 2 * np.pi * np.cumsum(2850 + 130 * np.sin(2 * np.pi * 34 * t) + 40 * np.minimum(1, t / .04)) / SR; return (np.sin(w) + .35 * np.sin(w * 1.09)) * (.62 + .38 * np.sin(2 * np.pi * 34 * t)) * np.minimum(1, t / .015) * np.minimum(1, (d - t) / .05) + filt(noise(d, r), "bp", [2200, 5200]) * .12 * np.minimum(1, (d - t) / .05)
    L = c.get("len", .6); parts = [one(.18), np.zeros(int(.09 * SR)), one(.18), np.zeros(int(.09 * SR)), one(L)] if c.get("triple") else [one(L)]
    return nrm(filt(reverb(np.concatenate(parts), 1.5, 4200, .38, 64), "lp", 5200, 1), .5)
def grass_steps(c, r):
    d = c["dur"]; ts = np.arange(.05, max(.1, d - .1), .36); return nrm(seq(d, [(t, r.uniform(.7, 1)) for t in ts], lambda i: filt(noise(.16, r), "bp", [300, 2400]) * np.sin(np.pi * tt(.16) / .16) ** 2 + np.sin(2 * np.pi * 78 * tt(.16)) * np.exp(-tt(.16) * 30) * .8, r, (.5, 3500, .1)), .45)
def score_roll(c, r):
    """Mechanical number flaps: n of them, settling on a last firmer one."""
    n = c.get("n", 8); d = min(c["dur"], .07 * n + .2); ts = [(k * max(.045, (d - .2) / max(1, n)), .6) for k in range(n)]; ts[-1] = (ts[-1][0], 1)
    return nrm(seq(d, ts, lambda i: filt(noise(.07, r), "bp", [900, 4200]) * np.exp(-tt(.07) * 95) + np.sin(2 * np.pi * (310 + 30 * (i % 3)) * tt(.07)) * np.exp(-tt(.07) * 70) * .7, r, (.8, 4200, .2)), .55)
def stamp_thud(c, r):
    t = tt(.9); y = np.sin(2 * np.pi * np.cumsum(70 + 90 * np.exp(-t * 40)) / SR) * np.exp(-t * 13) * 1.3 + filt(noise(.9, r), "bp", [180, 1100]) * np.exp(-t * 42) * 2 + filt(noise(.9, r), "hp", 2600) * np.exp(-t * 110) * .35
    return nrm(reverb(y, .8, 3000, .18, 65), .9)
def light_off(c, r):
    t = tt(.6); y = filt(noise(.6, r), "bp", [500, 2400]) * np.exp(-t * 75) * 1.4 + np.sin(2 * np.pi * 96 * t) * np.exp(-t * 15) + np.sin(2 * np.pi * 1180 * t) * np.exp(-t * 24) * .1
    return nrm(reverb(y, 1.6, 2400, .45, 66), .7)
def paper(c, r):
    d = .6; t = tt(d); y = filt(noise(d, r), "hp", 1900) * sum(np.exp(-((t - m) / w) ** 2) * g for m, w, g in ((.07, .03, .8), (.16, .02, 1), (.24, .045, .6), (.4, .05, .35))) * slowmod(d, r, 70, .2, 1); return nrm(reverb(y, .7, 7000, .14, 15), .7)
def cloth(c, r): d = .7; t = tt(d); return nrm(stereo(filt(noise(d, r), "bp", [300, 2400]) * np.exp(-((t - .25) / .13) ** 2) * slowmod(d, r, 30, .4, 1)), .5)
def step(r, hard=1): t = tt(.16); return np.sin(2 * np.pi * (75 + 60 * np.exp(-t * 60)) * t) * np.exp(-t * 34) + filt(noise(.16, r), "bp", [400, 2600]) * np.exp(-t * 48) * hard
def footsteps(c, r): return nrm(seq(1, [(k * .34 + .03, r.uniform(.7, 1)) for k in range(3)], lambda i: step(r, .8), r, (1.5, 3200, .4)), .7)
def run(c, r): d = c["dur"] - .2; return fade(nrm(seq(d, [(k * .082 + r.uniform(-.015, .015) + .02, r.uniform(.3, 1)) for k in range(int(d / .082))], lambda i: step(r, 1), r, (.9, 3500, .3)), .7), .02, .5)
def rubble(c, r):
    d = 2.0; y = np.zeros(int((d + .3) * SR))
    for _ in range(120): k = r.exponential(.45); f = r.uniform(90, 900); g = np.exp(-k * 1.2) * r.uniform(.2, 1); t = tt(.13); h = (np.sin(2 * np.pi * f * t) * np.exp(-t * 45) + filt(noise(.13, r), "bp", [f, f * 5]) * np.exp(-t * 50) * 1.5) * g; i = int(min(k, d - .1) * SR); y[i:i + len(h)] += h[:len(y) - i]
    return nrm(reverb(y, 1.4, 3000, .3, 16), .7)
def blocks(c, r):
    y = np.zeros(int(1.3 * SR))
    for k in range(16): f = r.uniform(620, 1500); t = tt(.09); h = np.sin(2 * np.pi * f * t) * np.exp(-t * 80) + .5 * np.sin(2 * np.pi * f * 2.7 * t) * np.exp(-t * 130); i = int(min(1.1, .03 + abs(r.normal(.2, .22))) * SR); y[i:i + len(h)] += h * r.uniform(.3, 1)
    return nrm(reverb(y, .8, 6000, .2, 17), .7)
def toy_pop(c, r): t = tt(.35); return nrm(reverb(np.sin(2 * np.pi * np.cumsum(150 + 500 * np.exp(-t * 45)) / SR) * np.exp(-t * 20) + filt(noise(.35, r), "bp", [700, 3500]) * np.exp(-t * 40) * .7, .7, 5000, .2, 18), .8)
def shell_whistle(c, r): d = .5; t = tt(d); u = t / d; return fade(nrm(stereo(np.sin(2 * np.pi * np.cumsum(2100 - 1100 * u) / SR) * u ** 1.5 + filt(noise(d, r), "bp", [1200, 3200]) * u ** 2 * .6), .5), .02, .02)

# ---------------------------------------------------------------- outback and road sounds (kept soft on purpose)
def wheat(c, r):
    d = c["dur"] + .3
    def ch(d, r): return filt(noise(d, r), "bp", [1700, 6200]) * slowmod(d, r, 1.3, .05, 1) ** 2 * slowmod(d, r, 24, .55, 1) + .35 * filt(noise(d, r), "bp", [500, 1500]) * slowmod(d, r, .8, .2, 1)
    return fade(nrm(wide(ch, d, r), .3), .4, .6)
def bush_birds(c, r):
    """Sparse, distant warbles and two-note calls."""
    d = c["dur"]; y = np.zeros((int((d + .5) * SR), 2)); t0 = r.uniform(.2, .7)
    while t0 < d - .5:
        f, k, p = r.uniform(1300, 2300), int(r.integers(2, 5)), r.uniform(-.7, .7); g = r.uniform(.4, 1)
        for j in range(k):
            q = r.uniform(.09, .2); t = tt(q); u = t / q; ff = f * (1 + r.uniform(-.18, .22) * u + .05 * np.sin(2 * np.pi * 24 * t)); h = (np.sin(2 * np.pi * np.cumsum(ff) / SR) + .25 * np.sin(4 * np.pi * np.cumsum(ff) / SR)) * np.sin(np.pi * u) ** 1.5 * g; i = int((t0 + j * r.uniform(.17, .24)) * SR)
            if i + len(h) < len(y): y[i:i + len(h)] += stereo(h, p)
        t0 += r.uniform(1.1, 2.4)
    return nrm(reverb(y, 2.4, 3200, .9, 41), .3)
def emu_boom(c, r):
    """The female emu's low drumming call, felt more than heard."""
    y = np.zeros(int(2.2 * SR))
    for k, g in ((0, 1), (.42, .85), (.86, .6)): t = tt(.34); h = np.sin(2 * np.pi * (92 - 12 * t / .34) * t) * np.sin(np.pi * t / .34) ** 1.2 * g; i = int(k * SR); y[i:i + len(h)] += h + .3 * np.sin(2 * np.pi * 184 * t) * np.sin(np.pi * t / .34) ** 2 * g
    return nrm(reverb(y, 1.6, 900, .4, 42), .6)
def pad_step(r, w=1.0): t = tt(.2); return (np.sin(2 * np.pi * (62 + 40 * np.exp(-t * 50)) * t) * np.exp(-t * 26) * w + filt(noise(.2, r), "bp", [300, 1700]) * np.exp(-t * 34) * .5 + filt(noise(.2, r), "hp", 2600) * np.exp(-t * 26) * .12)
def emu_walk(c, r): d = c["dur"] - .1; p = c.get("period", .55); return nrm(filt(seq(d, [(k * p + .05 + r.uniform(-.02, .02), r.uniform(.7, 1)) for k in range(max(1, int(d / p)))], lambda i: pad_step(r), r, (.9, 2600, .25)), 'lp', 2600, 1), .55)
def herd(c, r):
    """Many soft feet on dry ground."""
    d = c["dur"]; rate = c.get("rate", 26); ts = np.sort(r.uniform(0, d, int(d * rate))); y = np.zeros((int((d + 1) * SR), 2))
    for t0 in ts: h = pad_step(r, .8) * r.uniform(.15, 1) ** 1.5; i = int(t0 * SR); y[i:i + len(h)] += stereo(h, r.uniform(-.8, .8))
    y[:int((d) * SR)] += wide(lambda d, r: filt(noise(d, r), "lp", 170) * slowmod(d, r, 6, .4, 1) * .5, d, r)[:int(d * SR)]
    return fade(nrm(filt(reverb(y, 1.3, 2200, .35, 43), "lp", 3400, 1), .5), .5, .9)
def old_truck(c, r):
    """Side-valve four at a lazy idle or a labouring pull."""
    d = c["dur"] + .2; t = tt(d); f = c.get("rpm", 14) * (1 + .05 * np.sin(2 * np.pi * .7 * t) + .02 * slowmod(d, r, 6, -1, 1)); ph = np.cumsum(f) / SR; cyl = np.floor(ph) % 4; k = ph % 1
    y = np.exp(-k * 7) * np.sin(2 * np.pi * k * 3.2) * (1 + .22 * np.sin(cyl * 1.7)); y = filt(y, "lp", 620) + .22 * filt(noise(d, r), "bp", [250, 1500]) * np.exp(-k * 5) + .05 * np.sin(2 * np.pi * np.cumsum(f * 9.1) / SR)
    return fade(nrm(reverb(filt(y, "hp", 38), .5, 2600, .14, 44), .5), .35, .7)
def rattle(c, r):
    d = c["dur"]; y = np.zeros(int((d + .4) * SR)); t0 = .05
    while t0 < d - .2:
        for f in (240, 610, 1150): t = tt(.16); h = np.sin(2 * np.pi * f * r.uniform(.9, 1.1) * t) * np.exp(-t * 48) * r.uniform(.2, .8); i = int((t0 + r.uniform(0, .05)) * SR); y[i:i + len(h)] += h
        t0 += r.uniform(.14, .42)
    return fade(nrm(reverb(y, .6, 2800, .2, 45), .38), .1, .4)
def fence_creak(c, r):
    d = 1.1; t = tt(d); ph = np.cumsum(70 + 45 * np.sin(np.pi * t / d) + slowmod(d, r, 14, -8, 8)) / SR; y = sum(filt(np.exp(-(ph % 1) * 8), "bp", [a, a * 1.3]) * g for a, g in ((330, 1), (760, .7), (1500, .3))) * np.sin(np.pi * t / d) * slowmod(d, r, 10, .3, 1)
    y = np.concatenate([y, np.zeros(int(.5 * SR))]); q = tt(.4); i = int(1.0 * SR); y[i:i + len(q)] += (np.sin(2 * np.pi * 170 * q) * np.exp(-q * 24) + filt(noise(.4, r), "bp", [250, 1800]) * np.exp(-q * 40)) * .8
    return nrm(reverb(y, 1.0, 2800, .25, 46), .5)
def gun_far(c, r):
    """A Lewis gun a long way off: soft rounded thuds, no crack."""
    n = c.get("n", 9); y = np.zeros(int((n * .115 + 1.2) * SR))
    for k in range(n): t = tt(.3); h = np.sin(2 * np.pi * (72 + 50 * np.exp(-t * 40)) * t) * np.exp(-t * 20) + filt(noise(.3, r), "lp", 520) * np.exp(-t * 26) * 1.2; i = int((k * .115 + r.uniform(0, .008)) * SR); y[i:i + len(h)] += h * r.uniform(.75, 1)
    y = reverb(filt(y, "lp", 760), 2.8, 800, .9, 47); a = int(.05 * SR); y[:a] *= np.linspace(0, 1, a)[:, None]; return nrm(y, .42)
def crate(c, r): t = tt(.5); return nrm(reverb(sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * q) for f, a, q in ((88, 1, 17), (176, .6, 26), (390, .3, 40))) + filt(noise(.5, r), "bp", [220, 1900]) * np.exp(-t * 42) * .8, .9, 2400, .22, 48), .6)
def map_slide(c, r): d = 1.3; t = tt(d); y = filt(noise(d, r), "bp", [900, 4200]) * np.sin(np.pi * t / d) ** 1.4 * slowmod(d, r, 45, .35, 1); return nrm(reverb(y, .8, 5000, .16, 49), .34)
def soft_mark(c, r): t = tt(1.6); f = c.get("f", 392); return nrm(reverb((np.sin(2 * np.pi * f * t) + .3 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 3)) * np.exp(-t * 3.4) * np.minimum(1, t / .012), 2, 4000, .5, 50), .36)
def peck(c, r):
    y = np.zeros(int(1.1 * SR))
    for k in (0, .26, .47): t = tt(.12); h = filt(noise(.12, r), "bp", [900, 3800]) * np.exp(-t * 46) + .6 * np.sin(2 * np.pi * 340 * t) * np.exp(-t * 60); i = int(k * SR); y[i:i + len(h)] += h * r.uniform(.6, 1)
    return nrm(reverb(y, .5, 4500, .12, 51), .4)
def air(c, r):
    """A slow breath of wind that carries one scene into the next."""
    d = 1.5; t = tt(d); u = t / d; y = wide(lambda d, r: filt(noise(d, r), "bp", [260, 1500]), d, r) * (np.sin(np.pi * u) ** 2)[:, None]; return nrm(y, .3)

def night_sea(c, r):
    """Long slow swell heard from above: low wash, soft hiss on each crest."""
    d = c["dur"] + .4
    def ch(d, r): t = tt(d); w = .5 + .5 * np.sin(2 * np.pi * t / 5.2 + r.uniform(0, 1.2)); return filt(noise(d, r), "bp", [70, 420]) * (.45 + .55 * w) * 1.5 + filt(noise(d, r), "bp", [700, 3200]) * w ** 3 * .26 + filt(noise(d, r), "bp", [250, 900]) * slowmod(d, r, .5, .1, .5)
    return fade(nrm(wide(ch, d, r), .4), .5, .6)
def underwater(c, r):
    """Muffled pressure, slow movement and faint surface shimmer."""
    d = c["dur"] + .4; t = tt(d)
    def ch(d, r): return filt(noise(d, r), "lp", 230) * slowmod(d, r, .6, .5, 1) * 2.6 + filt(noise(d, r), "bp", [240, 620]) * slowmod(d, r, 1.1, .05, .5) + .10 * np.sin(2 * np.pi * (58 + 1.5 * np.sin(2 * np.pi * .13 * tt(d))) * tt(d))
    return fade(nrm(reverb(wide(ch, d, r), 1.8, 900, .4, 61), .42), .4, .7)
def bubbles(c, r):
    d = c["dur"]; y = np.zeros((int((d + .6) * SR), 2)); k = 0.1
    while k < d - .3:
        p = r.uniform(-.7, .7)
        for j in range(int(r.integers(3, 11))):
            q = r.uniform(.03, .085); t = tt(q); f = r.uniform(380, 1300); h = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.1 * (t / q) ** 1.5)) / SR) * np.sin(np.pi * np.minimum(1, t / q)) ** .7 * np.exp(-t / q * 2.4) * r.uniform(.25, 1); i = int((k + j * r.uniform(.03, .075)) * SR)
            if i + len(h) < len(y): y[i:i + len(h)] += stereo(h, p)
        k += r.uniform(.5, 1.5)
    return nrm(reverb(filt(y, "lp", 2600), 1.4, 1800, .5, 62), .34)
def thunder(c, r):
    """Distant and rolling, no crack."""
    d = 4.2; t = tt(d); g = sum(np.exp(-((t - m) / w) ** 2) * a for m, w, a in ((.5, .3, .8), (1.1, .35, 1), (1.9, .5, .6), (2.8, .6, .3))); y = wide(lambda d, r: filt(noise(d, r), "lp", 190) * slowmod(d, r, 7, .4, 1), d, r) * g[:, None]; return fade(nrm(reverb(y, 3, 500, .8, 63), .6), .15, 1.2)
def rain(c, r):
    d = c["dur"] + .3
    def ch(d, r):
        y = filt(noise(d, r), "bp", [1300, 7000]) * slowmod(d, r, 2, .6, 1) * .5 + filt(noise(d, r), "bp", [300, 1100]) * .4
        for _ in range(int(d * 90)): i = int(r.uniform(0, d - .02) * SR); n = int(r.uniform(.0015, .005) * SR); y[i:i + n] += r.standard_normal(n) * np.linspace(1, 0, n) * r.uniform(.4, 1.6)
        return y
    return fade(nrm(wide(ch, d, r), .32), .5, .6)
def radials(c, r):
    """Vintage radial engines at cruise. n: how many, start: spin-up seconds, far: 0..1, swell: passes by."""
    d = c["dur"] + .4; t = tt(d); n = c.get("n", 1); st = c.get("start", 0); far = c.get("far", .3); y = np.zeros((len(t), 2))
    for k in range(n):
        on = np.clip((t - k * .45) / st, 0, 1) if st else np.ones(len(t)); rp = (18 + 1.1 * k + .35 * np.sin(2 * np.pi * (.17 + .05 * k) * t + k)) * (.35 + .65 * on ** .7); ph = np.cumsum(rp) / SR; h = sum(np.sin(2 * np.pi * ph * m + m * m + k) * a for m, a in ((1, .5), (2, .55), (3, .9), (4.5, 1), (6, .6), (7.5, .35), (9, .45), (13.5, .2), (18, .12))); pr = (.55 + .45 * np.sin(2 * np.pi * ph * 3)) * filt(noise(d, r), "bp", [90, 900]) * 1.5; q = sat((h * .5 + pr * .7) * np.minimum(1, on * 6) ** 2, 1.3)
        if st: q *= .3 + .7 * on
        y += stereo(q, (k - (n - 1) / 2) * .5 / max(1, n - 1) if n > 1 else 0)
    if c.get("swell"): y *= np.exp(-((t - d * c["swell"]) / (d * .32)) ** 2)[:, None] * .9 + .1
    if c.get("fade"): y *= np.linspace(1, 0, len(y))[:, None] ** 1.6
    y = y[:len(t)]; return fade(nrm(reverb(filt(y, "lp", 2400 - 1900 * far, 1), 1.2, 1400, .15 + .4 * far, 64), .5), .3, .5)
def static(c, r):
    """Quiet radio hiss with a wandering heterodyne whistle; fades with the signal. No voices."""
    d = c["dur"]; t = tt(d); hiss = filt(noise(d, r), "bp", [500, 3000]) * slowmod(d, r, 9, .35, 1) * slowmod(d, r, 2, .5, 1); cr = np.zeros(len(t))
    for _ in range(int(d * 7)): i = int(r.uniform(0, d - .05) * SR); n = int(r.uniform(.002, .02) * SR); cr[i:i + n] += r.standard_normal(n) * np.linspace(1, 0, n) * r.uniform(.5, 2.4)
    wh = np.sin(2 * np.pi * np.cumsum(820 + 180 * np.sin(2 * np.pi * .31 * t) + 60 * np.sin(2 * np.pi * 1.7 * t)) / SR) * .10 * slowmod(d, r, 3, 0, 1); g = np.interp(t, [0, d * .45, d * .82, d], [1, .8, .12, 0]); return nrm(reverb(filt(hiss + filt(cr, "bp", [700, 2800]) + wh, "bp", [350, 3000]) * g, .4, 3000, .1, 65), .4)
def relay(c, r):
    """Navigation gear: soft instrument ticks over a faint hum."""
    d = c["dur"]; t = tt(d); y = seq(d - .1, [(k * .37 + .1, .6 + .4 * (k % 2)) for k in range(int(d / .37))], lambda i: filt(tickf(r, i % 2 == 0), "lp", 3600), r, (.35, 3000, .12)); y[:len(t)] += stereo((np.sin(2 * np.pi * 400 * t) * .05 + np.sin(2 * np.pi * 120 * t) * .09)); return fade(nrm(y, .3), .1, .3)
def shimmer(c, r):
    """Legend only: a glassy, wordless glow."""
    d = c["dur"] + .8; t = tt(d); y = sum(stereo(np.sin(2 * np.pi * f * (1 + .0016 * np.sin(2 * np.pi * v * t + f)) * t) * a * (.6 + .4 * np.sin(2 * np.pi * v * 2 * t + f)), p) for f, a, v, p in ((523.3, .7, .31, -.4), (659.3, .45, .23, .4), (784, .4, .37, -.2), (1174.7, .22, .29, .5), (1568, .12, .41, 0))); return fade(nrm(reverb(y, 2.6, 5000, .8, 66), .28), .5, .8)
def jet_far(c, r): d = c["dur"] + .3; y = wide(lambda d, r: filt(noise(d, r), "bp", [80, 700]) * slowmod(d, r, 1, .6, 1), d, r) * np.sin(np.pi * np.clip(tt(d) / d, 0, 1))[:, None] ** .8; return fade(nrm(reverb(y, 1.6, 900, .5, 67), .34), .3, .5)

# --- river, flags, calendar, treaty
def river(c, r):
    """Small river close by: low murmur with liquid, wandering gurgles."""
    d = c["dur"] + .3; y = wide(lambda d, r: filt(noise(d, r), "bp", [260, 1100]) * slowmod(d, r, 1.6, .5, 1) + filt(noise(d, r), "bp", [1400, 4200]) * slowmod(d, r, 3.5, .1, .4) * .55, d, r)
    for _ in range(int(d * 16)):
        q = r.uniform(.03, .09); t = tt(q); f = r.uniform(420, 1500); h = np.sin(2 * np.pi * np.cumsum(f * (1 + .7 * t / q)) / SR) * np.sin(np.pi * t / q) ** 1.5 * r.uniform(.04, .22); i = int(r.uniform(0, d - .1) * SR); y[i:i + len(h)] += stereo(h, r.uniform(-.7, .7))
    return fade(nrm(reverb(y, .9, 4200, .2, 71), .38), .2, .35)
def songbirds(c, r):
    """European garden birds: quick bright phrases, far apart and far away."""
    d = c["dur"]; y = np.zeros((int((d + .6) * SR), 2)); t0 = r.uniform(.05, .4)
    while t0 < d - .45:
        f, k, p, g, tw = r.uniform(2600, 4300), int(r.integers(3, 8)), r.uniform(-.8, .8), r.uniform(.35, 1), r.uniform(.07, .13)
        for j in range(k):
            q = tw * r.uniform(.55, .9); t = tt(q); u = t / q; a, b = r.uniform(-.16, .2), r.uniform(-.12, .12); h = np.sin(2 * np.pi * np.cumsum(f * (1 + a * u + b * np.sin(np.pi * u))) / SR) * np.sin(np.pi * u) ** 1.3 * g; i = int((t0 + j * tw) * SR)
            if i + len(h) < len(y): y[i:i + len(h)] += stereo(h, p)
        t0 += k * tw + r.uniform(.5, 1.5)
    return nrm(filt(reverb(y, 2, 5200, .7, 72), "lp", 6500, 1), .26)
def cal_flip(c, r):
    """n stiff pages turning, every: seconds between them."""
    n, ev = c.get("n", 6), c.get("every", .25)
    def one(i): t = tt(.24); return filt(noise(.24, r), "bp", [1100, 5200]) * np.exp(-((t - .06) / .035) ** 2) * slowmod(.24, r, 60, .3, 1) * .8 + (filt(noise(.24, r), "bp", [350, 2200]) * 1.3 + np.sin(2 * np.pi * (230 + 14 * i) * t)) * np.exp(-np.maximum(0, t - .13) * 60) * (t > .13) * .8
    return nrm(seq(n * ev + .1, [(k * ev, 1 if k == n - 1 else .75) for k in range(n)], one, r, (.7, 5000, .16)), .55)
def flag_flap(c, r):
    d = c["dur"]; ts, t = [], .05
    while t < d - .25: ts.append((t, r.uniform(.4, 1))); t += r.uniform(.2, .36)
    def one(i): q = .22; t = tt(q); return filt(noise(q, r), "bp", [140, 1300]) * np.sin(np.pi * t / q) ** 2 + filt(noise(q, r), "bp", [900, 2600]) * np.exp(-((t - .09) / .02) ** 2) * .5
    return fade(nrm(seq(d, ts, one, r, (.8, 3000, .2)), .42), .05, .3)
def quill(c, r):
    """Goose quill on parchment: short dry strokes."""
    d = min(c["dur"], c.get("len", 1.3)); y = np.zeros(int((d + .3) * SR)); t0 = 0.0
    while t0 < d - .1:
        q = r.uniform(.06, .17); t = tt(q); h = filt(noise(q, r), "bp", [1800, 6200]) * np.sin(np.pi * t / q) ** .6 * slowmod(q, r, 130, .2, 1) * r.uniform(.5, 1); i = int(t0 * SR); y[i:i + len(h)] += h; t0 += q + r.uniform(.01, .05)
    return nrm(reverb(y, .6, 6000, .12, 73), .42)
def wax_stamp(c, r):
    t = tt(.9); y = np.sin(2 * np.pi * np.cumsum(64 + 70 * np.exp(-t * 36)) / SR) * np.exp(-t * 14) * 1.4 + filt(noise(.9, r), "lp", 700) * np.exp(-t * 30) * 2 + filt(noise(.9, r), "bp", [500, 2100]) * np.exp(-((t - .1) / .05) ** 2) * slowmod(.9, r, 40, .2, 1) * .35
    return nrm(reverb(y, .9, 2600, .2, 74), .85)
def sparkle(c, r):
    """Flag changing colour: a soft run of small chimes. down: 1 reverses it."""
    f = [1046.5, 1318.5, 1568, 1976, 2349]; f = f[::-1] if c.get("down") else f; return nrm(filt(seq(1.2, [(k * .07, .6 + .1 * k) for k in range(5)], lambda i: bell(f[i], 1.1, r, ((1, 1, 1.5), (2.76, .18, 4))), r, (2.2, 6000, .45)), "lp", 6000, 1), .36)
def quack(c, r):
    """One unimpressed duck."""
    n = c.get("n", 1); y = np.zeros(int((n * .3 + .4) * SR))
    for k in range(n):
        q = .2; t = tt(q); u = t / q; f = 232 * (1 + .16 * np.sin(np.pi * u) - .2 * u) * (1 - .04 * k); ph = np.cumsum(f) / SR; b = np.exp(-(ph % 1) * 7) - .14; h = (filt(b, "bp", [780, 1250]) * 1.7 + filt(b, "bp", [1900, 2900]) + .3 * b + filt(noise(q, r), "bp", [900, 2600]) * .12) * np.minimum(1, t / .012) * np.minimum(1, (q - t) / .06); i = int(k * .27 * SR); y[i:i + len(h)] += h * (1 - .2 * k)
    return nrm(reverb(y, .9, 4000, .2, 75), .6)
def woof(c, r):
    t = tt(.26); f = 190 + 210 * np.exp(-((t - .05) / .05) ** 2); ph = np.cumsum(f) / SR; b = np.exp(-(ph % 1) * 5) - .2; y = (filt(b, "bp", [350, 1100]) * 1.5 + filt(b, "bp", [1300, 2400]) * .6 + filt(noise(.26, r), "bp", [500, 2600]) * .22) * np.minimum(1, t / .012) * np.exp(-np.maximum(0, t - .09) * 24); return nrm(reverb(y, .9, 3600, .2, 76), .55)
def shin_kick(c, r):
    t = tt(.5); y = np.sin(2 * np.pi * np.cumsum(120 + 160 * np.exp(-t * 60)) / SR) * np.exp(-t * 24) * 1.2 + filt(noise(.5, r), "bp", [700, 2600]) * np.exp(-t * 90) * 1.2 + np.sin(2 * np.pi * 410 * t) * np.exp(-t * 48) * .5; return nrm(reverb(y, .6, 3600, .15, 77), .75)
def boing(c, r):
    d = .7; t = tt(d); f = 330 * (1 + .35 * np.exp(-t * 3) * np.sin(2 * np.pi * 11 * t)); return nrm(reverb((np.sin(2 * np.pi * np.cumsum(f) / SR) + .3 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 6) * np.minimum(1, t / .006), .9, 4000, .2, 78), .4)

def town_air(c, r):
    """Small-town square: soft breeze with a little distant life."""
    d = c["dur"] + .3; return fade(nrm(reverb(wide(lambda d, r: filt(noise(d, r), "bp", [180, 1100]) * slowmod(d, r, .8, .4, 1) + filt(noise(d, r), "bp", [500, 1600]) * slowmod(d, r, 4, 0, .22), d, r), 1.4, 3200, .3, 81), .3), .2, .35)
def boot_land(c, r):
    """Two heavy football boots hitting cobbles: thud, stud clatter, leather."""
    def one(i): t = tt(.5); return np.sin(2 * np.pi * np.cumsum(56 + 120 * np.exp(-t * 34)) / SR) * np.exp(-t * 11) * 1.5 + filt(noise(.5, r), "bp", [250, 1400]) * np.exp(-t * 46) * 2 + sum(np.sin(2 * np.pi * f * t) * np.exp(-t * 85) * .28 for f in (1480, 2210, 2950))
    return nrm(seq(.7, [(0, 1), (.045, .8), (.15, .16)], one, r, (1.1, 3600, .2)), .95)
def boot_bonk(c, r):
    t = tt(.6); y = np.sin(2 * np.pi * np.cumsum(105 + 190 * np.exp(-t * 52)) / SR) * np.exp(-t * 17) * 1.4 + filt(noise(.6, r), "bp", [420, 2000]) * np.exp(-t * 62) * 1.7; return nrm(reverb(y, .8, 3600, .16, 82), .85)
def ground_split(c, r):
    """Cobbles tearing apart: crack, then grinding stone and falling grit."""
    d = min(max(.8, c["dur"]), 1.9); y = wide(lambda d, r: filt(noise(d, r), "lp", 210) * 2.2 * slowmod(d, r, 14, .4, 1) + filt(noise(d, r), "bp", [300, 1500]) * slowmod(d, r, 32, 0, 1) * .8, d, r) * (np.minimum(1, tt(d) / .05) * np.exp(-tt(d) * 1.7))[:, None]
    for _ in range(int(30 * d)):
        q = .09; t = tt(q); i = int(r.uniform(0, d - .1) ** 1.2 * SR); i = min(i, len(y) - int(q * SR) - 1); h = (filt(noise(q, r), "bp", [700, 3600]) * np.exp(-t * 70) + np.sin(2 * np.pi * r.uniform(300, 900) * t) * np.exp(-t * 60) * .5) * r.uniform(.1, .7); y[i:i + len(h)] += stereo(h, r.uniform(-.8, .8))[:len(y) - i]
    k = tt(.25); h = filt(noise(.25, r), "bp", [500, 4200]) * np.exp(-k * 38) * 2.2; y[:len(h)] += stereo(h, 0); return fade(nrm(reverb(y, 1.1, 3400, .18, 83), .9), .004, .4)
def town_rise(c, r):
    """Miniature town coming up: soft wooden and stone taps, rising in pitch."""
    n = 11; return nrm(seq(1.3, [(.1 * k, .5 + .04 * k) for k in range(n)], lambda i: np.sin(2 * np.pi * (330 * 2 ** (SCL[i % 7] / 12 + i // 7)) * tt(.16)) * np.exp(-tt(.16) * 34) + filt(noise(.16, r), "bp", [700, 2600]) * np.exp(-tt(.16) * 80) * .5, r, (1.3, 4200, .28)), .5)
SCL = [0, 2, 4, 5, 7, 9, 11]
def light_wave(c, r):
    """Lamps coming on across a town: a run of little glass notes, left then right."""
    f = [587, 740, 880, 1175, 1480, 1760]; d = 2.2; y = np.zeros((int(d * SR), 2))
    for k in range(18): h = bell(f[int(r.integers(6))], .9, r, ((1, 1, 2.5), (2.76, .12, 6))) * (.3 + .5 * r.random()); i = int((.05 + k * .06) * SR); y[i:i + len(h)] += stereo(h, -.7 if k % 2 == 0 else .7)[:len(y) - i]
    return nrm(filt(reverb(y, 2, 5200, .4, 84), "lp", 5200, 1), .4)
def stretch(c, r):
    """A rubbery creak that rises as a very long dog gets longer."""
    d = min(1.5, c["dur"]); t = tt(d); f = 170 + 260 * (t / d) ** 1.4 + 9 * np.sin(2 * np.pi * 13 * t); ph = np.cumsum(f) / SR; return fade(nrm(reverb(filt(np.exp(-(ph % 1) * 6) - .16, "bp", [400, 2200]) * slowmod(d, r, 24, .5, 1), .7, 4200, .14, 85), .4), .05, .1)
def workshop(c, r):
    """Small workshop: room tone, distant tapping hammers and a treadle turning."""
    d = c["dur"] + .3; y = wide(lambda d, r: filt(noise(d, r), "bp", [110, 520]) * .5 * slowmod(d, r, 1, .6, 1), d, r); t = .15
    while t < d - .2: q = .12; k = tt(q); h = (np.sin(2 * np.pi * r.uniform(290, 420) * k) * np.exp(-k * 62) + filt(noise(q, r), "bp", [700, 2600]) * np.exp(-k * 95)) * r.uniform(.25, .6); i = int(t * SR); y[i:i + len(h)] += stereo(h, r.uniform(-.7, .7))[:len(y) - i]; t += r.choice([.3, .3, .45, .8])
    return fade(nrm(reverb(y, .9, 3200, .26, 86), .4), .12, .3)
def sewing(c, r):
    """Old treadle sewing machine: quick needle clicks over a wheel rumble."""
    d = min(c["dur"], 2.6); ts = []; t = .05
    while t < d - .12: ts.append((t, .7 + .3 * r.random())); t += .083 + .012 * np.sin(t * 4)
    y = seq(d, ts, lambda i: filt(noise(.05, r), "bp", [1100, 3800]) * np.exp(-tt(.05) * 130) + np.sin(2 * np.pi * (190 if i % 2 else 240) * tt(.05)) * np.exp(-tt(.05) * 75) * .7, r, (.6, 3600, .14)); return fade(nrm(y, .45), .08, .25)
def leather_cut(c, r):
    """Blade drawn through thick leather."""
    d = min(1.0, max(.5, c["dur"] - .2)); t = tt(d); y = filt(noise(d, r), "bp", [600, 3400]) * slowmod(d, r, 46, .35, 1) * np.sin(np.pi * np.clip(t / d, 0, 1)) ** .7 + filt(noise(d, r), "lp", 420) * .5 * np.sin(np.pi * t / d); return nrm(reverb(y, .5, 4800, .1, 87), .6)
def leather_creak(c, r):
    d = .55; t = tt(d); f = 62 + 50 * np.sin(np.pi * t / d) + 12 * slowmod(d, r, 12, -1, 1); ph = np.cumsum(f) / SR; return nrm(reverb(filt(np.exp(-(ph % 1) * 16), "bp", [480, 2300]) * np.sin(np.pi * t / d) ** .8 * slowmod(d, r, 22, .2, 1), .6, 3800, .14, 88), .4)
def shoe_set(c, r):
    t = tt(.35); return nrm(reverb(np.sin(2 * np.pi * np.cumsum(150 + 90 * np.exp(-t * 50)) / SR) * np.exp(-t * 26) + filt(noise(.35, r), "bp", [500, 2000]) * np.exp(-t * 70), .6, 3200, .15, 89), .6)
def shoe_nudge(c, r):
    t = tt(.4); y = filt(noise(.4, r), "bp", [380, 1700]) * np.exp(-((t - .05) / .035) ** 2) * slowmod(.4, r, 60, .4, 1) + np.sin(2 * np.pi * 165 * t) * np.exp(-np.maximum(0, t - .09) * 48) * (t > .09) * .8; return nrm(reverb(y, .6, 3600, .15, 90), .6)
def fall_whistle(c, r):
    d = .5; t = tt(d); return fade(nrm(reverb(filt(np.sin(2 * np.pi * np.cumsum(1250 * np.exp(-t * 1.9)) / SR), "lp", 2200), .5, 3000, .12, 94), .3), .03, .15)
def paper_tear(c, r):
    """Thick document ripped down the middle."""
    d = .75; t = tt(d); y = filt(noise(d, r), "bp", [900, 7200]) * slowmod(d, r, 90, .1, 1) ** 1.5 * np.minimum(1, t / .03) * np.exp(-np.maximum(0, t - .5) * 16) * (1 + .7 * t / d); return nrm(reverb(y, .7, 7000, .12, 91), .8)
def low_hit(c, r):
    d = 2.2; t = tt(d); return fade(nrm(reverb(np.sin(2 * np.pi * np.cumsum(41 + 34 * np.exp(-t * 16)) / SR) * np.exp(-t * 2.6) + filt(noise(d, r), "lp", 160) * np.exp(-t * 6), 2, 1600, .25, 92), .85), .004, .5)
def factory(c, r):
    """Shoe works: rhythmic belt-driven presses behind a wall."""
    d = c["dur"] + .3; per = .52; y = seq(d, [(k * per + o, g) for k in range(int(d / per)) for o, g in ((.05, 1), (.3, .55))], lambda i: np.sin(2 * np.pi * np.cumsum(72 + 40 * np.exp(-tt(.3) * 30)) / SR) * np.exp(-tt(.3) * 17) + filt(noise(.3, r), "bp", [300, 1700]) * np.exp(-tt(.3) * 34) * .7, r, (.9, 1900, .3)); z = filt(noise(len(y) / SR + .01, r), "bp", [120, 700])[:len(y)] * .06; return fade(nrm(y + stereo(z, 0) if y.ndim > 1 else y + z, .4), .12, .3)
def chimney(c, r):
    """A chimney growing one size taller out of spite: a slide-whistle pop over grinding brick. f: pitch"""
    d = .42; t = tt(d); f = c.get("f", 1) * (260 + 420 * (t / d) ** 1.5); return nrm(reverb(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) ** .6 * .6 + filt(noise(d, r), "bp", [250, 1300]) * np.sin(np.pi * t / d) * .8, .8, 3600, .18, 93), .55)
def cobble_steps(c, r):
    """n people walking on cobbles in hard soles."""
    d = min(c["dur"], c.get("until", 99)); n = c.get("n", 2); ts = sorted((k * .52 + o * .52 / n + .04 + r.normal(0, .012), r.uniform(.5, 1)) for o in range(n) for k in range(int(d / .52) + 1)); ts = [(max(0, a), g) for a, g in ts if a < d - .05]
    return nrm(seq(d, ts, lambda i: np.sin(2 * np.pi * r.uniform(130, 175) * tt(.14)) * np.exp(-tt(.14) * 50) + filt(noise(.14, r), "bp", [900, 3600]) * np.exp(-tt(.14) * 105) * .9 + filt(noise(.14, r), "bp", [1600, 5000]) * np.exp(-((tt(.14) - .045) / .012) ** 2) * .25, r, (.9, 4200, .2)), .6)
def shop_bell(c, r): return nrm(seq(.9, [(0, 1), (.11, .7), (.2, .4)], lambda i: bell([2093, 2349, 2093][i], .8, r, ((1, 1, 5), (2.7, .3, 9))), r, (1.3, 6000, .25)), .35)

# ---------------------------------------------------------------- score
def flap_whir(c, r):
    """Split-flap board: a run of light plastic clacks that settles on a firm one."""
    d = c.get("len", .5); n = c.get("n", 12); u = np.linspace(0, 1, n); ts = d * (u if c.get("even") else .5 - .5 * np.cos(np.pi * u))
    def one(i): t = tt(.06); k = 1.5 if i == n - 1 else 1; return (filt(noise(.06, r), "bp", [1300, 5200]) * np.exp(-t * 150) + np.sin(2 * np.pi * (520 if k == 1 else 300) * t) * np.exp(-t * 110) * .6) * k
    return nrm(seq(d + .1, [(x, r.uniform(.6, .9) if k < n - 1 else 1) for k, x in enumerate(ts)], one, r, (.6, 4500, .16)), .5)
def soft_alarm(c, r):
    """Gentle twin-bell alarm."""
    d = c.get("len", .7); return nrm(filt(seq(d, [(k * .055, .7 + .3 * (k % 2)) for k in range(int(d / .055))], lambda i: bell(1568 if i % 2 else 1318, .5, r, ((1, 1, 4), (2.4, .35, 8), (4.1, .1, 12))), r, (1.1, 5000, .25)), "lp", 5200), .4)
def snore(c, r):
    """Soft cartoon snore in time with the sleeper's chest."""
    d = c["dur"]; t = tt(d); p = np.maximum(0, np.sin(2.1 * (t + c.get("ph", 0)))) ** 1.5; f = 62 + 12 * p; b = np.maximum(0, np.sin(2 * np.pi * np.cumsum(f) / SR)) ** 5
    return fade(nrm(reverb(filt(noise(d, r), "bp", [190, 1100]) * b * p + .3 * filt(noise(d, r), "bp", [700, 2400]) * np.maximum(0, -np.sin(2.1 * (t + c.get("ph", 0)))) ** 3 * .35, .6, 2500, .15, 90), .35), .05, .2)
def crumple(c, r):
    """A page screwed into a ball, then gone with a soft pop."""
    d = .55; n = int(d * SR); y = np.zeros(n)
    for _ in range(95): i = int(r.beta(1.6, 2.2) * (d - .06) * SR); m = int(r.uniform(.004, .03) * SR); y[i:i + m] += filt(r.standard_normal(m), "bp", [900, 6500]) * np.exp(-np.linspace(0, 6, m)) * r.uniform(.2, 1)
    t = tt(.3); pop = np.sin(2 * np.pi * np.cumsum(180 + 620 * np.exp(-t * 50)) / SR) * np.exp(-t * 28); z = np.concatenate([y, np.zeros(int(.3 * SR))]); i = int(.5 * SR); z[i:i + len(pop)] += pop * 1.1; return nrm(reverb(z, .6, 5000, .15, 91), .6)
def page_slap(c, r): t = tt(.3); return nrm(reverb(filt(noise(.3, r), "bp", [300, 3000]) * np.exp(-t * 60) + np.sin(2 * np.pi * 130 * t) * np.exp(-t * 35) * .8, .7, 4200, .18, 92), .6)
def phone_ring(c, r):
    """Old desk phone heard across the office: ring, gap, ring."""
    d = c["dur"]; t = tt(d); on = ((t * 1.05) % 1 < .62).astype(float); on = filt(on, "lp", 40, 1); y = (np.sin(2 * np.pi * 1180 * t) + .7 * np.sin(2 * np.pi * 1480 * t) + .25 * np.sin(2 * np.pi * 2950 * t)) * (.55 + .45 * np.sign(np.sin(2 * np.pi * 21 * t))) * on
    return fade(nrm(reverb(filt(y, "lp", 3200), .8, 3200, .22, 93), .32), .02, .15)
def ping(c, r):
    """Friendly two-note payment notification with a small buzz underneath."""
    t = tt(.5); bz = np.sin(2 * np.pi * 155 * t) * (np.sin(2 * np.pi * 9 * t) > -.2) * np.exp(-t * 5) * .35; y = seq(.5, [(0, .8), (.13, 1)], lambda i: bell([1175, 1760][i], .8, r, ((1, 1, 2.5), (2, .25, 5), (3, .1, 8))), r, (1.3, 6500, .28)); m = min(len(y), len(bz)); y[:m] += (bz[:m, None] if y.ndim > 1 else bz[:m]); return nrm(y, .55)
def coins(c, r):
    n = c.get("n", 9); return nrm(seq(.9, [(.05 + k * .085 + r.uniform(-.02, .02), r.uniform(.4, 1)) for k in range(n)], lambda i: bell(r.uniform(2300, 3900), .25, r, ((1, 1, 2), (1.58, .6, 3), (2.63, .35, 5))), r, (.9, 7000, .2)), .32)
def fireworks_soft(c, r):
    """Distant fireworks: round thumps with a little crackle, never harsh."""
    d = c["dur"] + .6; y = np.zeros((int(d * SR), 2)); t0 = .02
    while t0 < d - .5:
        t = tt(1.1); b = filt(np.sin(2 * np.pi * np.cumsum(48 + 60 * np.exp(-t * 20)) / SR) * np.exp(-t * 7) + filt(noise(1.1, r), "lp", 420) * np.exp(-t * 9), "lp", 520); k = filt(noise(1.1, r), "bp", [2500, 7000]) * np.exp(-((t - .35) / .22) ** 2) * (r.random(len(t)) > .9965).astype(float); k = filt(k, "bp", [1800, 7000], 1) * 14; h = b + k * .25; i = int(t0 * SR); m = min(len(h), len(y) - i); y[i:i + m] += stereo(h[:m], r.uniform(-.5, .5)) * r.uniform(.6, 1); t0 += r.uniform(.22, .48)
    return fade(nrm(reverb(y, 2.2, 2400, .4, 94), .42), .01, .5)
def small_cheer(c, r):
    """A seaside crowd cheering a little way off."""
    d = c["dur"] + .3; t = tt(d); y = np.zeros(len(t))
    for _ in range(16):
        f0, v, p = r.uniform(190, 420), r.uniform(3, 6), r.uniform(0, 6); f = f0 * (1 + .12 * np.sin(2 * np.pi * r.uniform(.4, .9) * t + p) + .012 * np.sin(2 * np.pi * v * t)); ph = 2 * np.pi * np.cumsum(f) / SR; y += sum(np.sin(ph * k) / k for k in range(1, 7)) * slowmod(d, r, 2.5, .1, 1)
    y = filt(y, "bp", [520, 1500]) + .5 * filt(y, "bp", [1900, 2900]) + filt(noise(d, r), "bp", [500, 2400]) * 1.2; return fade(nrm(reverb(y * np.minimum(1, t / .25), 1.8, 2600, .5, 95), .32), .08, .5)
def island_hop(c, r):
    """An entire country leaves the sea: cork pop and dripping whoosh."""
    t = tt(.7); y = np.sin(2 * np.pi * np.cumsum(90 + 420 * (t / .7) ** .6) / SR) * np.exp(-t * 4) * .8 + filt(noise(.7, r), "bp", [500, 3200]) * np.exp(-((t - .12) / .12) ** 2) * .6; return nrm(reverb(y, 1, 3500, .2, 96), .5)
def splash(c, r):
    d = 1.5; t = tt(d); y = filt(noise(d, r), "bp", [180, 2400]) * np.exp(-t * 4) * np.minimum(1, t / .012) + np.sin(2 * np.pi * np.cumsum(42 + 60 * np.exp(-t * 16)) / SR) * np.exp(-t * 6) * 1.1 + filt(noise(d, r), "hp", 2600) * np.exp(-((t - .3) / .25) ** 2) * .2 * slowmod(d, r, 30, .2, 1); return nrm(reverb(y, 1.5, 3200, .3, 97), .62)
def tile_clicks(c, r):
    n = c.get("n", 5); return nrm(seq(n * .05 + .2, [(k * .05, 1) for k in range(n)], lambda i: bell(880 * 2 ** ([0, 2, 4, 7, 9, 12, 14][i % 7] / 12), .3, r, ((1, 1, 4), (4, .25, 9))), r, (.8, 5500, .22)), .38)
def line_swing(c, r):
    """The date line swinging over the islands like a skipping rope."""
    d = c.get("len", .8) + .2; t = tt(d); u = t / d; y = filt(noise(d, r), "bp", [350, 2000]) * np.sin(np.pi * u) ** 2 * .8 + sum(np.sin(2 * np.pi * f * (1 + .1 * np.sin(np.pi * u)) * t) * np.sin(np.pi * u) * a for f, a in ((392, .2), (587, .14), (784, .1))); return nrm(reverb(y, 1.2, 4500, .3, 98), .4)
def palms(c, r):
    """Trade wind in palm fronds: dry, high rustle."""
    d = c["dur"] + .3; return fade(nrm(wide(lambda d, r: filt(noise(d, r), "bp", [1600, 6000]) * slowmod(d, r, 1.4, .1, 1) * slowmod(d, r, 22, .5, 1) * .5 + filt(noise(d, r), "bp", [220, 700]) * slowmod(d, r, .8, .3, 1), d, r), .3), .25, .4)

# ------------------------------------------------------------ Pompeii
def _low(d, r, f=150): return wide(lambda d, r: filt(noise(d, r), "lp", f, 3) * slowmod(d, r, 5, .45, 1), d, r)
def vesuvius(c, r):
    """A deep, distant, steady roar with slow swells. No crack, no sudden start."""
    d = c["dur"] + .3; y = _low(d, r) + .25 * wide(lambda d, r: filt(noise(d, r), "bp", [150, 420]) * slowmod(d, r, 2, .2, 1), d, r); return fade(nrm(reverb(y, 2.6, 500, .6, 120)[:int(d * SR)], .6), min(.6, d * .3), min(.7, d * .4))
def shutters(c, r):
    """Two wooden leaves swinging on dry hinges, then a soft knock."""
    d = .95; t = tt(d); y = np.zeros((int(1.5 * SR), 2))
    for p, f0, o in ((-.5, 210, 0), (.5, 250, .05)):
        f = f0 + 70 * np.sin(np.pi * t / d) + slowmod(d, r, 14, -14, 14); ph = np.cumsum(f) / SR; h = filt(np.exp(-((ph % 1) * 8)) - .1, "bp", [500, 1500]) * np.sin(np.pi * t / d) ** 1.2 * .5; i = int(o * SR); y[i:i + len(h)] += stereo(h, p)
    k = tt(.3); kn = np.sin(2 * np.pi * 118 * k) * np.exp(-k * 26) + filt(noise(.3, r), "bp", [200, 1400]) * np.exp(-k * 50) * .7; i = int(c.get("knock", .9) * SR)
    if i + len(kn) <= len(y): y[i:i + len(kn)] += stereo(kn, 0) * 1.1
    return nrm(reverb(y, .9, 3000, .25, 121), .5)
def scatter_birds(c, r):
    """A small flock lifting off: soft wing flutter and a few chirps moving right."""
    d = 2.2; y = np.zeros((int((d + .3) * SR), 2))
    for b in range(7):
        t0, rate, p = r.uniform(0, .4), r.uniform(9, 13), r.uniform(-.6, .1)
        for k in range(int(1.5 * rate)):
            t = tt(.05); h = filt(noise(.05, r), "bp", [500, 2400]) * np.sin(np.pi * t / .05) ** 2 * np.exp(-k / rate * 1.5); i = int((t0 + k / rate) * SR); y[i:i + len(h)] += stereo(h, min(.9, p + k / rate * .6))
    for _ in range(9): q = r.uniform(.05, .1); t = tt(q); f = r.uniform(2300, 3400); i = int(r.uniform(.05, 1.5) * SR); h = np.sin(2 * np.pi * (f * t + 2500 * t * t * r.choice([-1, 1]))) * np.sin(np.pi * t / q) ** 2 * .3; y[i:i + len(h)] += stereo(h, r.uniform(-.5, .8))
    return nrm(reverb(y, 1.6, 4000, .4, 122), .4)
def market(c, r):
    """Busy street: many soft far voices (no words), clinks and sandals."""
    d = c["dur"] + .3; y = np.zeros((int((d + .5) * SR), 2))
    for v in range(13):
        f0, p, t0 = r.choice([105, 120, 135, 190, 215, 240]), r.uniform(-.8, .8), r.uniform(-.3, .2)
        while t0 < d - .3:
            q = r.uniform(.1, .24); t = tt(q); f = f0 * (1 + .12 * np.sin(np.pi * t / q) * r.uniform(-1, 1)); z = np.exp(-((np.cumsum(f) / SR % 1) * 7)); a = r.uniform(350, 800); h = (filt(z, "bp", [a, a * 1.35]) + .5 * filt(z, "bp", [a * 2.4, a * 3])) * np.sin(np.pi * t / q) ** .8 * r.uniform(.3, 1); i = int(max(0, t0) * SR); y[i:i + len(h)] += stereo(h, p)[:len(y) - i]; t0 += q + r.choice([.02, .05, .3], p=[.5, .35, .15])
    for _ in range(int(d * 3)): t = tt(.12); f = r.uniform(1800, 3600); i = int(r.uniform(0, d - .2) * SR); y[i:i + len(t)] += stereo(np.sin(2 * np.pi * f * t) * np.exp(-t * 60) * .5, r.uniform(-.8, .8))
    return fade(nrm(reverb(y, 1.5, 2400, .7, 123), .35)[:int(d * SR)], .2, .4)
def pot_break(c, r):
    """A clay jar meeting the paving: one dull knock, then a scatter of shards."""
    y = np.zeros(int(1.4 * SR)); t = tt(.25); k = np.sin(2 * np.pi * 240 * t) * np.exp(-t * 40) + filt(noise(.25, r), "bp", [400, 2600]) * np.exp(-t * 38) * .8; y[:len(k)] += k * .8
    for _ in range(30): f = r.uniform(900, 3200); t = tt(.1); h = (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 1.59 * t)) * np.exp(-t * r.uniform(45, 90)); i = int(min(1.2, .02 + r.exponential(.2)) * SR); y[i:i + len(h)] += h * r.uniform(.05, .35)
    return nrm(reverb(y, 1, 4200, .25, 124), .55)
def pumice(c, r):
    """Light stones pattering on tiles and paving all around."""
    d = c["dur"] + .2; y = np.zeros((int((d + .2) * SR), 2)); rate = c.get("rate", 34)
    for _ in range(int(d * rate)):
        f = r.uniform(500, 2100); t = tt(.07); h = (np.sin(2 * np.pi * f * t) * np.exp(-t * 95) + filt(noise(.07, r), "bp", [f, f * 2.6]) * np.exp(-t * 110) * 1.2) * r.uniform(.1, 1) ** 1.6; i = int(r.uniform(0, d - .08) * SR); y[i:i + len(h)] += stereo(h, r.uniform(-.9, .9))
    return fade(nrm(reverb(y, .8, 4500, .22, 125)[:int(d * SR)], .45), .3, .35)
def pumice_indoors(c, r): return nrm(filt(pumice({**c, "rate": 26}, r), "lp", 520, 2), .35)
def catch(c, r): t = tt(.3); return nrm(reverb(np.sin(2 * np.pi * 190 * t) * np.exp(-t * 45) + filt(noise(.3, r), "bp", [500, 2600]) * np.exp(-t * 60) * .7, .5, 4000, .15, 126), .5)
def dust(c, r):
    d = min(1.8, c["dur"]); y = np.zeros(int((d + .1) * SR)); y[:int(d * SR)] += filt(noise(d, r), "bp", [1800, 6500]) * slowmod(d, r, 9, .1, 1) * np.sin(np.pi * tt(d) / d) * .5
    for _ in range(26): t = tt(.03); i = int(r.uniform(.05, d - .05) * SR); y[i:i + len(t)] += np.sin(2 * np.pi * r.uniform(1400, 3600) * t) * np.exp(-t * 190) * r.uniform(.2, .8)
    return nrm(reverb(y, .7, 5000, .2, 127), .35)
def beam_creak(c, r):
    """Old timber taking a load: slow low groans."""
    d = min(c["dur"], c.get("len", 1.6)); t = tt(d); y = 0
    for f0, a in ((46, 1), (63, .6)): f = f0 * (1 + .5 * (t / d) ** 2) + slowmod(d, r, 9, -6, 6); z = np.exp(-((np.cumsum(f) / SR % 1) * 10)); y = y + a * sum(filt(z, "bp", [b, b * 1.3]) * g for b, g in ((210, 1), (430, .8), (820, .4)))
    return fade(nrm(reverb(y * slowmod(d, r, 4, .15, 1) * (.3 + .7 * t / d), 1, 2200, .3, 128), .55), .15, .4)
def roof_fall(c, r):
    """Tiles, beams and stones sliding down. Swells over a third of a second instead of slamming."""
    a = rubble(c, r); b = pumice({"dur": 1.8, "rate": 90}, r); n = max(len(a), len(b)); y = np.zeros((n, 2)); y[:len(a)] += a; y[:len(b)] += b * np.exp(-tt(len(b) / SR)[:len(b), None] * 1.4); d = n / SR; lo = _low(d, r, 120)[:n] * np.exp(-((tt(d)[:n, None] - .45) / .4) ** 2); y += nrm(lo, .7)[:n]; return fade(nrm(y, .65), .16, .5)
def ash_wind(c, r): d = c["dur"] + .3; return fade(nrm(wide(lambda d, r: filt(noise(d, r), "bp", [220, 900]) * slowmod(d, r, .9, .3, 1) + filt(noise(d, r), "bp", [2400, 6500]) * slowmod(d, r, 1.6, .02, .2), d, r), .4), .35, .5)
def current(c, r):
    """The pyroclastic current: far away and low, steadily coming closer."""
    d = c["dur"] + .2; n = int(d * SR); u = np.arange(n) / n; y = (_low(d, r, 110)[:n] * 1.6 + wide(lambda d, r: filt(noise(d, r), "bp", [160, 700]) * slowmod(d, r, 7, .5, 1), d, r)[:n] * (.15 + .5 * u[:, None])) * (.18 + .82 * u[:, None] ** 1.7); return fade(nrm(reverb(y, 1.8, 900, .4, 129), .7), .4, .7)
def rewind(c, r):
    """Soft tape-style swoosh running backwards."""
    d = min(1.1, c["dur"]); t = tt(d); u = t / d; y = filt(noise(d, r), "bp", [400, 2600]) * u ** 1.5 * .5 + np.sin(2 * np.pi * np.cumsum(180 + 620 * u ** 2 + 40 * np.sin(2 * np.pi * 15 * t)) / SR) * u * .25; y = np.stack([y * (1 - u * .5), y * (.5 + u * .5)], 1); return fade(nrm(reverb(y, .8, 4000, .25, 130), .4), .1, .12)

def midi(n): return 440 * 2 ** ((n - 69) / 12)
def saw(f, d, r, voices=5, det=.006):
    t = tt(d); y = np.zeros(len(t))
    for v in np.linspace(-det, det, voices): ph = (f * (1 + v) * t + r.random()) % 1; y += 2 * ph - 1
    return y / voices
def score(m, D):
    r = rs(m.get("seed", 1)); N = int((D + 3) * SR); beat = 60 / m["bpm"]; bar = beat * 4; root = m["root"]; T, I = zip(*m["intensity"]); inten = lambda t: float(np.interp(t, T, I))
    # i - VI - iv - V in the minor key given by root; two bars each
    prog = m.get("progression", [[0, 3, 7], [-4, 0, 3], [5, 8, 12], [7, 11, 14]]); L = {k: np.zeros((N, 2)) for k in ("pad", "ost", "drum", "low", "bell")}
    def put(k, t, y, g=1, pan=0.0):
        i = int(t * SR);
        if i >= N or i < 0: return
        y = stereo(y, pan) if y.ndim == 1 else y; e = min(N, i + len(y)); L[k][i:e] += y[:e - i] * g
    nb = int(D / bar) + 1
    for b in range(nb):
        t0, ch, v = b * bar, prog[(b // 1) % len(prog)], inten(b * bar + .01)
        for j, n in enumerate(ch):  # strings pad
            d = bar + .5; y = filt(saw(midi(root + 12 + n), d, r, 7, .007), "lp", 500 + 1500 * v); t = tt(d); y *= np.minimum(1, t / .5) * np.minimum(1, (d - t) / .5) * (1 + .12 * np.sin(2 * np.pi * 5.2 * t + j)); put("pad", t0, y, .10 + .12 * v, (j - 1) * .5)
        d = bar + .1; t = tt(d); y = (np.sin(2 * np.pi * midi(root - 12 + ch[0] % 12) * t) + .5 * filt(saw(midi(root + ch[0] % 12 - 12), d, r), "lp", 260)) * np.minimum(1, t / .05) * np.minimum(1, (d - t) / .2); put("low", t0, y, .16 + .16 * v)
        pat = [0, 0, 2, 0, 1, 0, 2, 1, 0, 0, 2, 0, 1, 2, 1, 0]
        for s in range(16):  # spiccato ostinato
            ts = t0 + s * beat / 4; w = inten(ts)
            if w < .3 or (w < .6 and s % 2): continue
            n = root + 24 + ch[pat[s]]; h = filt(saw(midi(n), .2, r, 4, .005), "lp", 900 + 3400 * w) * env(.2, .004, 3.4); put("ost", ts, h, (.13 + .17 * w) * (1.3 if s % 4 == 0 else .85), .35 if s % 2 else -.35)
        for s in range(16):  # war drums
            ts = t0 + s * beat / 4; w = inten(ts); hit = {0: 1, 6: .7, 8: .85, 11: .5, 14: .65}.get(s, 0) if w > .72 else {0: .9, 10: .55}.get(s, 0) if w > .42 else {0: .5}.get(s, 0) if w > .3 else 0
            if hit: d = .9; t = tt(d); h = np.sin(2 * np.pi * np.cumsum(52 + 75 * np.exp(-t * 28)) / SR) * np.exp(-t * 6.5) + filt(noise(d, r), "bp", [140, 1300]) * np.exp(-t * 38) * .55; put("drum", ts, sat(h, 1.6), hit * (.25 + .5 * w), .2 * np.sin(s))
            if w > .9 and s % 2 == 0: t = tt(.1); put("drum", ts, filt(noise(.1, r), "bp", [500, 4200]) * np.exp(-t * 60), .16, .4)
        if v < .5:  # sparse bell-piano motif in quiet passages
            for s, k in ((0, 2), (1.5, 1), (2.5, 0)): f = midi(root + 36 + ch[k]); t = tt(2); put("bell", t0 + s * beat, sum(np.sin(2 * np.pi * f * p * t) * a * np.exp(-t * q) for p, a, q in ((1, 1, 2.2), (2, .35, 3.5), (3.01, .12, 6))) * np.minimum(1, t / .004), .11, .25 * (k - 1))
    mix = reverb(L["pad"], 3, 3500, .5, 21)[:N] + reverb(L["ost"], 1.6, 5000, .28, 22)[:N] + reverb(L["drum"], 2.2, 2600, .3, 23)[:N] + L["low"] + reverb(L["bell"], 3, 5000, .7, 24)[:N]
    tN = np.arange(N) / SR; g = .55 + .45 * np.interp(tN, T, I)
    for a, b in m["silence"]: g *= 1 - np.clip((tN - a) / .06, 0, 1) * (tN < b)
    return (mix * g[:, None])[:int(round(D * SR))]


def run_mix(tl, cfg, out: Path):
    D = tl["duration"]; N = int(round(D * SR)); mx = cfg["mix"]
    v, sr = sf.read(out / "narration.wav"); assert sr == SR; voice = np.zeros(N); voice[:min(N, len(v))] = v[:N]
    rms = np.sqrt(np.convolve(voice ** 2, np.ones(1920) / 1920, "same")); on = (rms > .012).astype(float); k = int(.16 * SR); duck = np.minimum(1, np.convolve(on, np.hanning(2 * k) / k, "same") * 1.4)
    sdir = out / "sfx"; sdir.mkdir(exist_ok=True); sfx = np.zeros((N + SR * 6, 2))
    for i, c in enumerate(tl["cues"]):
        if c["name"] not in globals(): sys.exit(f"[audio] unknown sound '{c['name']}'")
        y = globals()[c["name"]](c, rs(i + 11)); f = sdir / f"{c['name']}.wav"
        if not f.exists(): sf.write(f, y, SR, subtype="PCM_16")
        a = int(c["t"] * SR)
        if a < 0: y = y[-a:]; a = 0
        sfx[a:a + len(y)] += (y * c.get("gain", 1))[:len(sfx) - a]
    sfx = sfx[:N]; music = (__import__(tl["music"]["style"]) if tl["music"].get("style") in ("soothing", "epic") else sys.modules[__name__]).score(tl["music"], D); music = music / np.abs(music).max() * .9; sf.write(out / "music.wav", music, SR, subtype="PCM_24"); sf.write(out / "sfx_mix.wav", sfx * .5, SR, subtype="PCM_24")
    m = music * mx["music"] * (1 - mx["duckMusic"] * duck)[:, None] + np.tanh(sfx * mx["sfx"]) * (1 - mx["duckSfx"] * duck)[:, None]
    m = m - .30 * np.stack([sosfilt(butter(1, [900, 3500], "bp", fs=SR, output="sos"), m[:, c]) for c in (0, 1)], 1) * duck[:, None]  # carve room for speech
    y = m + (reverb(voice, .5, 5000, .05, 30)[:N] * .82) * mx["voice"]; e = int(.012 * SR); y[:e] *= np.linspace(0, 1, e)[:, None]; y[-e:] *= np.linspace(1, 0, e)[:, None]
    # look-ahead limiter
    pk = np.abs(y).max(1); w = 480; g = np.minimum(1, .84 / np.maximum(pk, 1e-9)); from scipy.ndimage import minimum_filter1d, uniform_filter1d; g = uniform_filter1d(minimum_filter1d(g, 2 * w), w); sf.write(out / "premaster.wav", y * g[:, None], SR, subtype="PCM_24")
    ex = cfg["export"]; I = f"I={ex['loudness']}:TP={ex['truePeak']}:LRA=11"
    p = subprocess.run(["ffmpeg", "-hide_banner", "-i", out / "premaster.wav", "-af", f"loudnorm={I}:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr; j = json.loads(p[p.rindex("{"):])
    # static gain to target, then a true-peak limiter: keeps the dynamics of the pause before the bombardment
    gain = ex["loudness"] - float(j["input_i"]); lim = 10 ** (ex["truePeak"] / 20) * .93
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", out / "premaster.wav", "-af", f"volume={gain}dB,aresample=192000,alimiter=limit={lim}:attack=2:release=60:level=false,aresample=48000", "-c:a", "pcm_s24le", out / "mix.wav"], check=True)
    return {"premaster_lufs": j["input_i"], "gain_db": round(gain, 2)}
