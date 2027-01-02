"""Driving, cinematic score ("style": "epic"): a fast string pulse, war drums, low brass and choir in D minor. Composed here
and played on the MIT-licensed FluidR3 soundfont, with synthesised booms and risers. One steady tempo is fitted to the film
so that the last beat runs straight into the first; every section snaps to a beat, and sounds ringing past the end wrap round."""
import shutil, sys, tempfile
from pathlib import Path
import numpy as np
from soothing import play, FONTS, SR
# semitones above the root, D: i, VI, iv, V, bII (the dark Phrygian step), VII
CH = {"i": [0, 3, 7], "VI": [-4, 0, 3], "iv": [5, 8, 12], "V": [-5, -1, 2], "bII": [1, 5, 8], "VII": [-2, 2, 5]}
# e: overall level; osc: string pulse; drum: war drums 0-3 (density); brass, choir, trem (shivering strings), heart (soft heartbeat), tick (dry clock pulse)
MOODS = {
    "ignite": dict(prog=["i", "i", "bII", "i"], e=.8, osc=.8, drum=1, brass=.35, choir=0, trem=.6),
    "blast": dict(prog=["i", "VI"], e=1.05, osc=1, drum=3, brass=1, choir=.8, trem=.5),
    "march": dict(prog=["i", "VI", "iv", "V"], e=.85, osc=1, drum=2, brass=.45, choir=0, trem=0),
    "choice": dict(prog=["i", "bII"], e=.7, osc=.55, drum=0, brass=.25, choir=.35, trem=.9, heart=1, tick=.8),
    "assault": dict(prog=["i", "VI", "iv", "V"], e=1, osc=1, drum=3, brass=.8, choir=.35, trem=.3),
    "hide": dict(prog=["i", "bII"], e=.5, osc=.2, drum=0, brass=.1, choir=0, trem=.5, heart=1, tick=1),
    "run": dict(prog=["i", "VII", "VI", "V"], e=1.05, osc=1.1, drum=3, brass=1, choir=.55, trem=.3),
    "doom": dict(prog=["i", "bII", "VI", "V"], e=1.08, osc=.9, drum=3, brass=1.2, choir=.9, trem=.6),
    "question": dict(prog=["i", "bII"], e=.62, osc=.7, drum=1, brass=.2, choir=.3, trem=.8, heart=.8, tick=.9)}


def score(m, D):
    from audio import reverb, filt, rs
    font = next((f for f in FONTS if f and Path(f).exists()), None)
    if not font or not shutil.which("fluidsynth"): sys.exit("[music] needs fluidsynth and FluidR3_GM.sf2: sudo apt-get install fluidsynth fluid-soundfont-gm")
    r = rs(m.get("seed", 1)); root = m["root"]; nb = round(D * m["bpm"] / 60); bt = D / nb; T = 4.0; N = int(round((D + T) * SR))
    st = [round(a / bt) for a, _ in m["sections"]] + [nb]; L = {k: [] for k in ("low", "vio", "trem", "brass", "horn", "choir", "taiko", "timp", "pizz")}; boom, heart, rise, tick = [], [], [], []
    for i, (_, mood) in enumerate(m["sections"]):
        M, a, b = MOODS[mood], st[i], st[i + 1]; e = M["e"]; h = lambda: r.normal(0, .004)
        for q in range(a, b):
            c = CH[M["prog"][((q - a) // 4) % len(M["prog"])]]; s = q * bt; k = (q - a) % 4; left = b - q; V = lambda v: v * (.62 + .38 * min(1, e))
            if M["osc"]:   # galloping pulse: low strings on the root, violins answering with the chord
                for j in range(4):
                    L["low"].append((s + j * bt / 4 + h(), bt * .2, root - 12 + c[0] + (12 if j == 2 and k % 2 else 0), V([104, 66, 84, 70][j] * min(1.1, .45 + .55 * M["osc"]))))
                    if M["osc"] > .6: L["vio"].append((s + j * bt / 4 + h(), bt * .18, root + 12 + [c[0], c[2], c[1], c[2]][j] + (12 if k == 3 and j == 3 else 0), V([92, 60, 76, 64][j])))
            if k == 0:
                n = min(4, left) * bt
                if M["brass"]: L["brass"] += [(s, n * .92, root - 12 + c[0], V(70 + 36 * M["brass"])), (s, n * .92, root + (c[2] if c[2] < 9 else c[2] - 12), V(56 + 34 * M["brass"]))]; L["horn"] += [(s, n * .9, root + x, V(50 + 36 * M["brass"])) for x in c[:2]]
                if M["choir"]: L["choir"] += [(s, n, root + x + y, V(66 + 32 * M["choir"])) for x in c for y in (0, 12)]
                if M["trem"]: L["trem"] += [(s, n, root + 24 + x, V(40 + 44 * M["trem"])) for x in (c[0], c[1])]
            d = M["drum"]
            if d:
                hits = {1: [(0, 88)] if k in (0, 2) else [], 2: [[(0, 112), (.75, 72)], [(.5, 84)], [(0, 100), (.25, 60)], [(0, 76), (.5, 92), (.75, 70)]][k], 3: [[(0, 122), (.5, 76), (.75, 92)], [(0, 88), (.5, 104)], [(0, 116), (.25, 70), (.75, 90)], [(0, 98), (.25, 76), (.5, 106), (.75, 94)]][k]}[d]
                L["taiko"] += [(s + p * bt + h(), bt * .4, [53, 57, 60][int(r.integers(3))] if v < 95 else 46, V(v)) for p, v in hits]
                if k == 0 and d > 1: boom.append((s, e))
                if left == 1 and d > 1: L["timp"] += [(s + j * bt / 4, bt * .3, root - 12, V(66 + 14 * j)) for j in range(4)]
            if M.get("heart") and k in (0, 2): heart += [(s, M["heart"] * e), (s + .27 * bt / .47, .6 * M["heart"] * e)]
            if M.get("tick"): tick += [(s + j * bt / 2, M["tick"] * e * (1 if j == 0 else .55)) for j in range(2)]
            if M.get("tick") and k == 3: L["pizz"] += [(s, bt * .4, root + c[1], V(80)), (s + bt / 2, bt * .4, root + c[0], V(72))]
        nx = MOODS[m["sections"][(i + 1) % len(m["sections"])][1]]
        if nx["e"] > e + .12: rise.append((b * bt, min(3.2, (b - a) * bt * .8), nx["e"] - e))
    PR = dict(low=48, vio=48, trem=44, brass=57, horn=60, choir=52, taiko=116, timp=47, pizz=45)
    with tempfile.TemporaryDirectory() as d: X = {k: play(v, PR[k], D + T, font, Path(d), k) for k, v in L.items() if v}
    rms = lambda x: x / (np.sqrt((x ** 2).mean()) + 1e-9); G = dict(low=.95, vio=1.05, trem=.2, brass=.2, horn=.1, choir=.15, taiko=1.05, timp=.34, pizz=.16); pk = lambda x: x / (np.abs(x).max() + 1e-9)
    ph = (np.arange(N) / SR) % (bt / 4); ix = (np.arange(N) / SR / (bt / 4)).astype(int) % 4; gate = np.array([1.5, .75, 1.1, .85])[ix] * np.minimum(1, ph / .006) * np.exp(-ph / .042) * np.clip((bt / 4 - ph) / .006, 0, 1)
    mix = np.zeros((N, 2))
    for k, x in X.items():
        x = rms(x)[:N] * G[k]
        if k in ("low", "vio"): x = filt(x, "hp", 90 if k == "low" else 240, 1); x = np.tanh(x * 1.4) / 1.4 * gate[:len(x), None]   # short, biting bows
        if k == 'taiko': x = filt(x, 'hp', 75, 2)
        mix[:len(x)] += x
    def put(y, at, v, pan=0):
        p = int(at * SR); y = np.asarray(y)
        if p < 0: y = y[-p:]; p = 0
        y = y[:N - p]; mix[p:p + len(y)] += (y * v)[:, None] * [[1 - pan, 1 + pan]]
    t = np.arange(int(1.5 * SR)) / SR; sub = np.sin(2 * np.pi * (46 * t + 1.9 * (1 - np.exp(-t * 26)))) * np.exp(-t * 3.6); kn = filt(rs(3).standard_normal(len(t)), "bp", [90, 700]) * np.exp(-t * 22); bm = np.tanh(1.6 * (sub + .7 * pk(kn)))
    th = np.sin(2 * np.pi * (52 * t + .9 * (1 - np.exp(-t * 30)))) * np.exp(-t * 11); th = np.tanh(2 * th) * .8; tk = pk(filt(rs(9).standard_normal(int(.05 * SR)), "bp", [1800, 5200]) * np.exp(-np.arange(int(.05 * SR)) / (.007 * SR)))
    for s, v in boom: put(bm, s, 1.05 * v)
    u = np.arange(int(.16 * SR)) / SR; stick = pk(filt(rs(6).standard_normal(len(u)), 'bp', [320, 2600]) * np.exp(-u * 38))   # skin and stick, so the drums still read on a phone speaker
    for j, (s, _, _, v) in enumerate(L['taiko']): put(stick, max(0, s), 1.5 * (v / 120) ** 2, .18 * (-1) ** j)
    for s, v in heart: put(th, s, 1.3 * v)
    for j, (s, v) in enumerate(tick): put(tk, s, .42 * v, .25 * (-1) ** j)
    for s, n, v in rise:   # swell into the next, louder section: no sudden jump
        q = np.arange(int(n * SR)) / SR / n; w = rs(17).standard_normal(len(q)); lo, hi = filt(w, "bp", [200, 900]), filt(w, "bp", [1200, 5000]); y = (pk(lo) * (1 - q) + pk(hi) * q) * q ** 2.4; y[-240:] *= np.linspace(1, 0, 240); put(y, s - n, 1.1 * min(1, .5 + 1.4 * v))
    tm = np.arange(N) / SR; ts = np.array(st) * bt; lv = [MOODS[q]["e"] ** .25 for _, q in m["sections"]]; mix *= np.interp(tm % D, np.array([[x - .08, x + .03] for x in ts[1:-1]]).ravel() if len(lv) > 1 else [0], np.repeat(lv, 2)[1:-1] if len(lv) > 1 else lv)[:, None]
    hi = filt(mix, 'hp', 220, 1); y = (mix - hi) + reverb(hi, 1.8, 5200, .2, 31)[:N]; n = int(round(D * SR)); out = y[:n].copy(); tail = y[n:N]; out[:len(tail)] += tail   # ring-out wraps to the opening
    for a, b in m.get("silence", []): q = np.arange(n) / SR; out *= (1 - .97 * np.clip((q - a) / .12, 0, 1) * np.clip((b - q) / .15, 0, 1))[:, None]
    out = filt(out, "hp", 38, 2); c = np.abs(out).max() * .5; return np.tanh(out / c) * c
