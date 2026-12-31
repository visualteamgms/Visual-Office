"""Narration: Kokoro TTS per line, then word timings measured from the audio by an ASR model.

Produces .cache/<slug>/narration.wav (48 kHz) and words.json.
"""
import difflib, json, re, sys
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import resample_poly, butter, sosfilt

ROOT = Path(__file__).resolve().parent.parent
SR = 48000
norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())


def trim(a, sr, thr=0.012, pad=0.03):
    env = np.convolve(np.abs(a), np.ones(240) / 240, "same")
    i = np.flatnonzero(env > thr)
    p = int(pad * sr)
    return a[max(0, i[0] - p): i[-1] + 2 * p]


def recogniser():
    import sherpa_onnx
    d = ROOT / "models/sherpa-onnx-nemo-ctc-en-conformer-medium"
    return sherpa_onnx.OfflineRecognizer.from_nemo_ctc(model=str(d / "model.onnx"), tokens=str(d / "tokens.txt"), num_threads=4)


def heard_words(rec, a, sr):
    s = rec.create_stream(); s.accept_waveform(sr, a); rec.decode_stream(s)
    out = []
    for tok, t in zip(s.result.tokens, s.result.timestamps):
        if tok.startswith(("▁", " ")) or not out:
            out.append([tok.lstrip("▁ "), t])
        else:
            out[-1][0] += tok
    return [(norm(w), t) for w, t in out if norm(w)], s.result.text


SPOKEN = {"1896": 3, "25th": 2, "27th": 2, "500": 2}


def spoken_len(word, say_words, i):
    """How many spoken tokens a displayed word covers (e.g. '25th' -> 'twenty fifth')."""
    return SPOKEN.get(norm(word), 1)


def align(line, a, sr, rec, start):
    """Map displayed words -> times. Spoken text is matched to ASR words; gaps are interpolated by length."""
    disp = line["text"].split()
    say = [norm(w) for w in re.split(r"[\s\-]+", line.get("say", line["text"])) if norm(w)]
    heard, text = heard_words(rec, a, sr)
    t = [None] * len(say)
    for b in difflib.SequenceMatcher(None, say, [h[0] for h in heard], autojunk=False).get_matching_blocks():
        for k in range(b.size):
            t[b.a + k] = heard[b.b + k][1]
    matched = sum(x is not None for x in t) / len(t)
    dur = len(a) / sr
    if t[0] is None: t[0] = 0.03
    known = [i for i, x in enumerate(t) if x is not None] + [len(say)]
    tt = t + [dur - 0.06]
    for i0, i1 in zip(known, known[1:]):
        L = np.cumsum([0] + [len(say[j]) + 1 for j in range(i0, i1)])
        for j in range(i0 + 1, i1):
            tt[j] = tt[i0] + (tt[i1] - tt[i0]) * L[j - i0] / L[-1]
    words, k = [], 0
    counts = line.get("spokenCounts", {})
    for w in disp:
        n = counts.get(w, spoken_len(w, say, k))
        words.append({"w": w, "s": round(start + float(tt[k]), 3), "line": line["id"], "hot": norm(w) in {norm(x) for x in line.get("emphasis", [])}})
        k += n
    if k != len(say):
        sys.exit(f"[narrate] '{line['id']}': text and say disagree ({k} vs {len(say)} spoken words) - add spokenCounts")
    for x, y in zip(words, words[1:]): x["e"] = y["s"]
    words[-1]["e"] = round(start + dur - 0.05, 3)
    return words, text, matched


def master(a):
    """Warm, close documentary tone: rumble cut, low-mid warmth, gentle compression."""
    a = sosfilt(butter(2, 65, "hp", fs=SR, output="sos"), a)
    a = a + 0.28 * sosfilt(butter(1, [90, 220], "bp", fs=SR, output="sos"), a) + 0.22 * sosfilt(butter(1, 4200, "hp", fs=SR, output="sos"), a)
    env = np.sqrt(np.convolve(a ** 2, np.ones(960) / 960, "same") + 1e-9)
    g = np.minimum(1, (0.09 / env) ** 0.45); g = np.convolve(g, np.ones(480) / 480, "same")
    a = a * g
    return a / np.abs(a).max() * 0.85


def soothing(a):
    """Late-night storyteller tone: fuller chest, softened consonants, light levelling so quiet words stay audible."""
    from scipy.ndimage import uniform_filter1d
    f = lambda x, *b: sosfilt(butter(*b, fs=SR, output="sos"), x)
    a = f(a, 2, 60, "hp"); a = a + .34 * f(a, 1, [95, 260], "bp") - .16 * f(a, 1, [2400, 4200], "bp")
    s = f(a, 2, [5200, 9500], "bp"); e = np.sqrt(uniform_filter1d(s ** 2, 480) + 1e-10); a = a - s * (1 - np.minimum(1, (.010 / e) ** .6))  # de-ess
    env = np.sqrt(uniform_filter1d(a ** 2, 4800) + 1e-9); g = np.where(env > .012, (.09 / np.maximum(env, .012)) ** .32, (.09 / .012) ** .32 * np.minimum(1, env / .012)); a = a * uniform_filter1d(g, 7200)
    return a / np.abs(a).max() * 0.85


def run(cfg, out: Path):
    from kokoro_onnx import Kokoro
    k = Kokoro(str(ROOT / "models/kokoro-v1.0.onnx"), str(ROOT / "models/voices-v1.0.bin"))
    v = cfg["voice"]
    style = sum(k.get_voice_style(n) * w for n, w in v["blend"].items())
    rec = recogniser()
    lead = cfg.get("lead", 0.12)
    t, chunks, words, lines, heard = lead, [np.zeros(int(lead * SR))], [], [], []
    for L in cfg["narration"]:
        a, sr = k.create(L.get("say", L["text"]), voice=style, speed=v["speed"] * L.get("speed", 1), lang=v["lang"])
        a = trim(a, sr)
        w, txt, m = align(L, a.astype(np.float32), sr, rec, t)
        heard.append({"id": L["id"], "heard": txt, "match": round(m, 2)})
        a48 = resample_poly(a, SR // 8000, sr // 8000)
        a48 *= L.get("gain", 1) * 0.1 / np.sqrt((a48[np.abs(a48) > 0.01] ** 2).mean())
        n = int(L["pause"] * SR)
        lines.append({"id": L["id"], "s": round(t, 3), "e": round(t + len(a48) / SR, 3)})
        words += w; chunks += [a48, np.zeros(n)]
        t += (len(a48) + n) / SR
    a = (soothing if v.get("tone") == "soothing" else master)(np.concatenate(chunks))
    sf.write(out / "narration.wav", a, SR, subtype="PCM_24")
    speech = sum(l["e"] - l["s"] for l in lines)
    info = {"end": round(t, 3), "wpm": round(len(words) / t * 60), "words": words, "lines": lines, "heard": heard}
    (out / "words.json").write_text(json.dumps(info, indent=1, ensure_ascii=False))
    return info


if __name__ == "__main__":
    slug = sys.argv[1]
    import config; cfg = config.load(slug)
    out = ROOT / f".cache/{slug}"; out.mkdir(parents=True, exist_ok=True)
    r = run(cfg, out)
    print("end", r["end"], "wpm", r["wpm"])
    for h in r["heard"]: print(h["match"], h["id"], "|", h["heard"])
    for l in r["lines"]: print(l, " ".join(f"{w['w']}@{w['s']:.2f}" for w in r["words"] if w["line"] == l["id"]))
