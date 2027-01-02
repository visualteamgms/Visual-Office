"""Score for the Soothing History template: original piano, strings and celesta, composed here and played on the
MIT-licensed FluidR3 soundfont. Each section names a mood and starts on a story beat; bars stretch slightly to fit."""
import os, shutil, struct, subprocess, sys, tempfile
from pathlib import Path
import numpy as np, soundfile as sf
SR = 48000
FONTS = [os.environ.get("SOUNDFONT", ""), "/usr/share/sounds/sf2/FluidR3_GM.sf2", "/usr/share/soundfonts/FluidR3_GM.sf2", str(Path(__file__).resolve().parent.parent / "models/FluidR3_GM.sf2")]
# semitones above the root (D). Voiced openly: bass, then three or four upper notes.
CH = {"I": (0, [16, 19, 21, 26]), "Imaj": (0, [16, 19, 23, 26]), "vi": (-3, [12, 16, 19, 23]), "IV": (5 - 12, [12, 16, 19, 21]), "ii": (2, [14, 17, 21, 24]), "V": (7 - 12, [14, 19, 21, 26]), "iii": (4 - 12, [11, 14, 19, 23]), "vis": (-3, [12, 14, 19, 26])}
MOODS = {
    "mystery": dict(prog=["vi", "IV", "ii", "iii"], piano=.75, strings=.55, pad=.9, dens=.45, cel=0),
    "still": dict(prog=["IV"], piano=.35, strings=.12, pad=.5, dens=.15, cel=.8),
    "warm": dict(prog=["I", "vi", "IV", "V"], piano=1, strings=.7, pad=.7, dens=.8, cel=.25),
    "curious": dict(prog=["ii", "IV", "I", "V"], piano=.9, strings=.45, pad=.6, dens=.65, cel=.7),
    "motion": dict(prog=["vi", "IV", "I", "V"], piano=1, strings=.85, pad=.6, dens=1, cel=.35),
    "wistful": dict(prog=["vi", "ii", "IV", "V"], piano=.85, strings=.8, pad=.8, dens=.5, cel=0),
    "playful": dict(prog=["I", "IV", "ii", "V"], piano=.45, strings=.3, pad=.45, dens=.3, cel=.6, pizz=1, gain=1.6),
    "sly": dict(prog=["vi", "iii", "ii", "V"], piano=.3, strings=.35, pad=.6, dens=.2, cel=.35, pizz=.8, gain=1.7),
    "island": dict(prog=["I", "IV", "I", "V"], piano=.6, strings=.3, pad=.5, dens=.45, cel=.15, mar=1, shk=1, gain=1.25),
    "lagoon": dict(prog=["vi", "IV", "ii", "V"], piano=.7, strings=.45, pad=.8, dens=.4, cel=.3, mar=.7, shk=.45, gain=1.1),
    "tension": dict(prog=["vi", "ii", "vi", "iii"], piano=.4, strings=1, pad=1, dens=.3, cel=0, gain=1.15),
    # lyre-like harp over a Phrygian sway (iii - IV): an old Mediterranean colour that darkens section by section
    "pompeii": dict(prog=["iii", "IV", "iii", "vi"], piano=.55, strings=.5, pad=.8, dens=.35, cel=0, harp=1, gain=1.1),
    "ashfall": dict(prog=["iii", "IV", "vi", "iii"], piano=.45, strings=.75, pad=1, dens=.35, cel=0, harp=.75, gain=1.15),
    "hearth": dict(prog=["iii", "IV"], piano=.4, strings=.25, pad=.7, dens=.2, cel=.2, harp=.5),
    "dread": dict(prog=["vi", "IV", "ii", "iii"], piano=.35, strings=1.1, pad=1, dens=.45, cel=0, harp=.55, gain=1.25),
    "finale": dict(prog=["IV", "V", "I", "Imaj"], piano=1, strings=1, pad=.9, dens=.75, cel=.4)}
SCALE = [0, 2, 4, 5, 7, 9, 11]
MOTIFS = [[(0, 4), (1.5, 5), (2, 7), (3, 6)], [(0, 6), (1, 4), (2.5, 2)], [(.5, 2), (1.5, 4), (2, 5), (3, 4)], [(0, 7), (1.5, 6), (2, 4), (3.5, 2)], [(0, 4), (2, 2), (3, 1)]]


def vlq(n):
    b = [n & 127]
    while n > 127: n >>= 7; b.append((n & 127) | 128)
    return bytes(reversed(b))


def play(notes, program, D, font, tmp, name, reverb=False):
    """notes: (start s, length s, midi, velocity) -> stereo array"""
    ev = [(0, bytes([0xC0, program]))]
    for t, d, n, v in notes: ev += [(t, bytes([0x90, int(n), int(np.clip(v, 1, 127))])), (t + d, bytes([0x80, int(n), 0]))]
    ev.sort(key=lambda e: (e[0], e[1][0] == 0x90)); tick, body = 0, b""
    for t, m in ev: k = int(round(t * 960)); body += vlq(k - tick) + m; tick = k   # 480 per beat at 120 bpm = 960 per second
    body += vlq(960) + b"\xff\x2f\x00"; f = tmp / f"{name}.mid"; f.write_bytes(b"MThd" + struct.pack(">IHHH", 6, 0, 1, 480) + b"MTrk" + struct.pack(">I", len(body)) + body)
    subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.6", "-R", "0", "-C", "0", "-r", str(SR), "-F", str(tmp / f"{name}.wav"), font, str(f)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    a, _ = sf.read(tmp / f"{name}.wav"); out = np.zeros((int(round(D * SR)), 2)); n = min(len(a), len(out)); out[:n] = a[:n]; return out


def score(m, D):
    from audio import reverb, filt, rs
    font = next((f for f in FONTS if f and Path(f).exists()), None)
    if not font or not shutil.which("fluidsynth"): sys.exit("[music] needs fluidsynth and FluidR3_GM.sf2: sudo apt-get install fluidsynth fluid-soundfont-gm")
    r = rs(m.get("seed", 1)); root, barlen = m["root"], 240 / m["bpm"]; secs = m["sections"]; P, S, C, X, W, Z, Q, K, H = [], [], [], [], [], [], [], [], []; last = None
    for i, (t0, mood) in enumerate(secs):
        t1 = secs[i + 1][0] if i + 1 < len(secs) else D + 1; M = MOODS[mood]; n = max(1, round((t1 - t0) / barlen)); bar = (t1 - t0) / n; bt = bar / 4
        for b in range(n):
            s = t0 + b * bar; bass, up = CH[M["prog"][(b if n > 1 else 0) % len(M["prog"])]]; h = lambda: r.normal(0, .012)
            S += [(max(0, s - .12), bar + .35, root + 12 * (k == 0) + (bass if k == 0 else u), 58 + 6 * k * .5) for k, u in enumerate([0] + up[:3])]
            W += [(max(0, s - .1), bar + .4, root + bass, 62), (max(0, s - .1), bar + .4, root + up[1], 48)]
            X += [(max(0, s), bar + .1, root + bass, 60)]
            P.append((max(0, s + h()), bar * .98, root + bass, 44 * M["piano"] + 6))
            for q in range(1, 8):  # left hand rolls up through the chord
                if r.random() < M["dens"] * (.95 if q % 2 == 0 else .7): u = [up[0] - 12, up[1] - 12, up[0], up[2] - 12, up[1], up[0], up[2] - 12][q - 1]; P.append((s + q * bt / 2 + h(), bt * 1.8, root + max(u, bass + 5), (30 + 7 * r.random()) * (.7 + .3 * M["piano"])))
            if M["piano"] > .5 and (b % 4 != 3 or mood == "finale"):   # right hand: a short sung phrase, resting every fourth bar
                k = r.integers(len(MOTIFS)) if last is None or r.random() < .6 else last; last = k
                for q, deg in MOTIFS[k]:
                    note = 12 * (deg // 7) + SCALE[deg % 7]; tones = {(x % 12) for x in up} | {bass % 12}
                    if q in (0, 2) and note % 12 not in tones: note = min((x for x in range(note - 3, note + 4) if x % 12 in tones), key=lambda x: abs(x - note), default=note)
                    P.append((max(0, s + q * bt + h()), bt * 2.2, root + 24 + note, 46 + 8 * r.random() + 6 * (q == 0)))
            if M.get("pizz"):  # tiptoeing plucked strings: bass on the beat, chord tones between
                for q in range(8):
                    if q % 4 == 0 or r.random() < .78: u = [bass, up[0], up[1], up[0], bass + 7, up[1], up[2], up[1]][q] if q % 4 else [bass + 12, 0, 0, 0, bass + 7][q]; Z.append((s + q * bt / 2 + h() * .5, .22, root + u, (74 if q % 4 == 0 else 58) * M["pizz"]))
            if M.get("harp"):  # plucked lyre: a rising figure, last note left to ring
                for q, u in enumerate([bass + 12, up[0], up[1], up[2], up[1], up[2], up[3], up[2]]):
                    if q in (0, 2, 3, 6) or r.random() < .5: H.append((max(0, s + q * bt / 2 + h() * .6), bt * 1.6, root + 12 + u - (12 if q else 0), (62 if q in (0, 6) else 46) * M["harp"]))
            if M.get("mar"):  # soft marimba on the off-beats, hand shaker underneath
                for q in range(8):
                    if q in (0, 3, 6) or r.random() < .32: Q.append((max(0, s + q * bt / 2 + h() * .6), bt * .9, root + 12 + [up[0], up[1], up[2], up[1], up[0], up[2], up[3] - 12, up[1]][q], (64 if q in (0, 3, 6) else 46) * M["mar"]))
                K += [(s + q * bt / 4 + h() * .3, (1 if q % 4 == 2 else .5 if q % 2 == 0 else .28) * M["shk"]) for q in range(16)]
            if M["cel"] > 0 and r.random() < M["cel"]:
                for j, q in enumerate(r.choice([.5, 1.5, 2.5, 3], 2, replace=False)): C.append((s + q * bt, bt, root + 36 + up[j] - 12, 40 * (.6 + .4 * M["cel"])))
    with tempfile.TemporaryDirectory() as d:
        d = Path(d); L = {k: play(v, p, D + 4, font, d, k) for k, v, p in (("piano", P, 0), ("strings", S, 48), ("cello", X, 42), ("cel", C or [(0, .1, 60, 1)], 8), ("pad", W, 89), *([("pizz", Z, 45)] if Z else []), *([("mar", Q, 12)] if Q else []), *([("harp", H, 46)] if H else []))}
    N = len(L["piano"]); t = np.arange(N) / SR; T = [x for x, _ in secs] + [D]
    def lev(k): v = [MOODS[q][k] for _, q in secs]; return np.interp(t, np.array([[x - .5, x + .7] for x in T[:-1]]).ravel(), np.repeat(v, 2))[:, None] if len(v) > 1 else v[0]
    lp = lambda x, f: filt(x, "lp", f, 1)
    rms = lambda x: x / (np.sqrt((x ** 2).mean()) + 1e-9)
    mix = rms(lp(L["piano"], 5200)) * .95 + rms(lp(L["strings"], 3000)) * .55 * lev("strings") + rms(lp(L["cello"], 1500)) * .32 * lev("strings") + rms(lp(L["pad"], 2200)) * .3 * lev("pad") + rms(L["cel"]) * .16
    if Z: mix = mix + rms(lp(L["pizz"], 5600)) * .42
    if H: mix = mix + rms(lp(L["harp"], 5200)) * .5
    if Q:
        sh = np.zeros_like(mix); g = filt(rs(5).standard_normal(int(.09 * SR)), "bp", [4200, 9000]) * np.minimum(1, np.arange(int(.09 * SR)) / (.018 * SR)) * np.exp(-np.arange(int(.09 * SR)) / (.022 * SR))
        for s, v in K: i = int(max(0, s) * SR); e = min(len(sh), i + len(g)); sh[i:e] += (g[:e - i] * v)[:, None] * [[.8, 1.1]]
        mix = mix + rms(lp(L["mar"], 4200)) * .46 + sh / (np.abs(sh).max() + 1e-9) * .5
    if any("gain" in MOODS[q] for _, q in secs): mix = mix * np.interp(t, np.array([[x - .3, x + .3] for x in T[:-1]]).ravel(), np.repeat([MOODS[q].get("gain", 1) for _, q in secs], 2))[:, None]
    y = reverb(mix, 3.4, 4200, .34, 31)[:int(round(D * SR))]; n = int(1.2 * SR); y[:n] *= (np.linspace(.35, 1, n) ** 1)[:, None]
    for a, b in m.get("silence", []): q = np.arange(len(y)) / SR; y *= (1 - np.clip((q - a) / .1, 0, 1) * np.clip((b - q) / .12, 0, 1))[:, None]
    return filt(y, "hp", 45, 2)
