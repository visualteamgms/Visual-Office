"""Narration: Kokoro TTS per line, then word timings measured from the audio by an ASR model.

Produces .cache/<slug>/narration.wav (48 kHz) and words.json.
"""
import difflib, hashlib, json, re, subprocess, sys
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


def kokoro_speaker(v):
    from kokoro_onnx import Kokoro
    k = Kokoro(str(ROOT / "models/kokoro-v1.0.onnx"), str(ROOT / "models/voices-v1.0.bin")); style = sum(k.get_voice_style(n) * w for n, w in v["blend"].items())
    def speak(L):
        a, sr = k.create(L.get("say", L["text"]), voice=style, speed=v["speed"] * L.get("speed", 1), lang=v["lang"]); return trim(a, sr), sr
    return speak


def movement(a, sr):
    """Pitch (Hz) and its spread in semitones: a flat reading is what makes a voice sound synthetic."""
    a = sosfilt(butter(2, [60, 900], "bp", fs=sr, output="sos"), a); w, th, o = int(.04 * sr), np.sqrt((a ** 2).mean()) * .6, []
    for i in range(0, len(a) - w, int(.012 * sr)):
        x = a[i:i + w] - a[i:i + w].mean()
        if np.sqrt((x ** 2).mean()) < th: continue
        r = np.correlate(x, x, "full")[w - 1:]; lo, hi = sr // 220, sr // 62; k = lo + r[lo:hi].argmax()
        if r[k] > .5 * r[0]: o.append(sr / k)
    return (float(np.median(o)), float(12 * np.log2(np.percentile(o, 90) / np.percentile(o, 10)))) if len(o) > 5 else (0., 0.)


RUBBER = 'rubberband' in subprocess.run(['ffmpeg', '-hide_banner', '-filters'], capture_output=True, text=True).stdout
def pocket_speaker(v, rec, log):
    """Pocket TTS continues a short recording of a real voice. Each line gets several takes; the clearest, most natural one is kept."""
    import sherpa_onnx as so
    d = ROOT / "models/pocket-tts"; f = lambda n: str(d / n)
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=4, pocket=so.OfflineTtsPocketModelConfig(lm_flow=f("lm_flow.onnx"), lm_main=f("lm_main.onnx"), encoder=f("encoder.onnx"), decoder=f("decoder.onnx"), text_conditioner=f("text_conditioner.onnx"), vocab_json=f("vocab.json"), token_scores_json=f("token_scores.json")))))
    ref, rsr = sf.read(ROOT / v["reference"], dtype="float32")
    def speak(L):
        text = L.get("say", L["text"]); want = [norm(w) for w in re.split(r"[\s\-]+", text) if norm(w)]; best = None
        for seed in ([L["take"]] if "take" in L else range(1, v.get("takes", 5) + 1)):
            g = so.GenerationConfig(); g.reference_audio = ref; g.reference_sample_rate = rsr; g.num_steps = v.get("steps", 8); g.extra = {"seed": str(seed), "temperature": str(L.get("temperature", v.get("temperature", .7)))}
            ck = ROOT / ".cache/takes" / (hashlib.sha1(json.dumps([text, v["reference"], g.num_steps, g.extra]).encode()).hexdigest() + ".wav")
            if not ck.exists(): r = tts.generate(text, g); ck.parent.mkdir(parents=True, exist_ok=True); sf.write(ck, np.array(r.samples), r.sample_rate, subtype="FLOAT")
            a, sr = sf.read(ck, dtype="float64"); a = trim(a, sr); h, _ = heard_words(rec, resample_poly(a, 2, 3).astype(np.float32), 16000)
            m = difflib.SequenceMatcher(None, "".join(want), "".join(x[0] for x in h), autojunk=False).ratio(); f0, rng = movement(a, sr); wps = len(want) / (len(a) / sr)
            score = 3 * m + .05 * min(rng, 9) - .8 * abs(np.log(f0 / v.get("pitch", f0 or 1))) - .45 * abs(wps - L.get("rate", v.get("rate", 2.6))) if f0 else -9
            log.append(f"{L['id']} take {seed}: match {m:.2f} pitch {f0:.0f} Hz movement {rng:.1f} st, {wps:.2f} words/s, score {score:.2f}")
            if best is None or score > best[0]: best = (score, a, sr)
        a, sr = best[1], best[2]; slow = max(.92, min(1, v.get("ceiling", 3.0) / (len(want) / (len(a) / sr))))   # ease hurried lines by at most 8 %
        if slow < .995: q = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "f64le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", f"rubberband=tempo={slow:.4f}:formant=preserved:pitchq=quality" if RUBBER else f"atempo={slow:.4f}", "-f", "f64le", "-"], input=a.astype("<f8").tobytes(), capture_output=True, check=True); a = np.frombuffer(q.stdout, "<f8").copy()
        return a, sr
    return speak


def human(a):
    """Light touch for a voice that is already natural: close-mic warmth, no levelling, faint room so pauses are never digital silence."""
    from scipy.ndimage import uniform_filter1d
    f = lambda x, *b: sosfilt(butter(*b, fs=SR, output="sos"), x)
    a = f(a, 2, 55, "hp"); a = a + .22 * f(a, 1, [90, 240], "bp") + .10 * f(a, 1, [5000, 11000], "bp"); s = f(a, 2, [5200, 9500], "bp"); e = np.sqrt(uniform_filter1d(s ** 2, 480) + 1e-10); a = a - s * (1 - np.minimum(1, (.013 / e) ** .5))
    env = np.sqrt(uniform_filter1d(a ** 2, 9600) + 1e-9); a = a * uniform_filter1d(np.where(env > .02, (.09 / np.maximum(env, .02)) ** .2, (.09 / .02) ** .2), 9600); a = a / np.abs(a).max() * .85
    n = np.random.default_rng(3).normal(size=len(a)); room = f(n, 1, [90, 1400], "bp"); return a + room / np.sqrt((room ** 2).mean()) * 10 ** (-63 / 20)


def recorded(cfg, out, rec):
    """One finished performance of the whole script (voice.file). Speech is never cut: pauses stay as spoken (voice.gaps can lengthen the breath after a line), only word times are measured."""
    from scipy.ndimage import uniform_filter1d
    v = cfg["voice"]; raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(ROOT / v["file"]), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32).astype(float); lo = resample_poly(a, 1, 3).astype(np.float32); lead = cfg.get("lead", .12); N = cfg["narration"]
    say = [[norm(w) for w in re.split(r"[\s\-]+", L.get("say", L["text"])) if norm(w)] for L in N]; flat = [w for q in say for w in q]; h, _ = heard_words(rec, lo, 16000); at = {}
    for b in difflib.SequenceMatcher(None, flat, [x[0] for x in h], autojunk=False).get_matching_blocks():
        for k in range(b.size): at[b.a + k] = h[b.b + k][1]
    env = np.sqrt(uniform_filter1d(a ** 2, int(.03 * SR)) + 1e-12); cuts, k = [0], 0
    for q in say[:-1]:  # the quietest moment between two lines
        k += len(q); i0, i1 = max(j for j in at if j < k), min(j for j in at if j >= k); x0, x1 = int((at[i0] + .12) * SR), int((at[i1] + .03) * SR); cuts.append(x0 + int(env[x0:x1].argmin()))
    cuts.append(len(a)); gaps = [float(v.get("gaps", {}).get(L["id"], 0)) for L in N]
    if any(gaps):  # optional longer breaths between lines: quiet is added in the silence, the speech itself is untouched
        f, P, C = int(.012 * SR), [], [0]
        for c0, c1, g in zip(cuts, cuts[1:], gaps):
            x = a[c0:c1].copy(); x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f); P += [x, np.zeros(int(g * SR))]; C.append(C[-1] + len(x) + len(P[-1]))
        a, cuts = np.concatenate(P), C; env = np.sqrt(uniform_filter1d(a ** 2, int(.03 * SR)) + 1e-12); lo = resample_poly(a, 1, 3).astype(np.float32)
    words, lines, heard, thr = [], [], [], .03 * np.percentile(env, 98)
    for L, c0, c1 in zip(N, cuts, cuts[1:]):
        on = np.flatnonzero(env[c0:c1] > thr); s, e = c0 + max(0, on[0] - int(.03 * SR)), min(c1, c0 + on[-1] + int(.06 * SR)); w, txt, m = align(L, resample_poly(a[s:e], 1, 3).astype(np.float32), 16000, rec, lead + s / SR)
        words += w; heard.append({"id": L["id"], "heard": txt, "match": round(m, 2)}); lines.append({"id": L["id"], "s": round(lead + s / SR, 3), "e": round(lead + e / SR, 3)})
    y = {"soothing": soothing, "human": human}.get(v.get("tone"), master)(np.concatenate([np.zeros(int(lead * SR)), a])); sf.write(out / "narration.wav", y, SR, subtype="PCM_24"); end = lines[-1]["e"]; f0, rng = movement(lo.astype(float), 16000)
    info = {"end": end, "wpm": round(len(words) / end * 60), "words": words, "lines": lines, "heard": heard, "takes": [f"recorded {v['file']}: pitch {f0:.0f} Hz, movement {rng:.1f} st"]}
    (out / "words.json").write_text(json.dumps(info, indent=1, ensure_ascii=False)); return info


def run(cfg, out: Path):
    if cfg["voice"]["engine"] == "recorded": return recorded(cfg, out, recogniser())
    v = cfg["voice"]; rec = recogniser(); log = []; speak = pocket_speaker(v, rec, log) if v["engine"] == "pocket" else kokoro_speaker(v)
    lead = cfg.get("lead", 0.12)
    t, chunks, words, lines, heard = lead, [np.zeros(int(lead * SR))], [], [], []
    for L in cfg["narration"]:
        a, sr = speak(L)
        w, txt, m = align(L, resample_poly(a, 2, 3).astype(np.float32) if sr == 24000 else a.astype(np.float32), 16000 if sr == 24000 else sr, rec, t)
        heard.append({"id": L["id"], "heard": txt, "match": round(m, 2)})
        a48 = resample_poly(a, SR // 8000, sr // 8000)
        a48 *= L.get("gain", 1) * 0.1 / np.sqrt((a48[np.abs(a48) > 0.01] ** 2).mean())
        n = int(L["pause"] * SR)
        lines.append({"id": L["id"], "s": round(t, 3), "e": round(t + len(a48) / SR, 3)})
        words += w; chunks += [a48, np.zeros(n)]
        t += (len(a48) + n) / SR
    a = {"soothing": soothing, "human": human}.get(v.get("tone"), master)(np.concatenate(chunks))
    sf.write(out / "narration.wav", a, SR, subtype="PCM_24")
    speech = sum(l["e"] - l["s"] for l in lines)
    info = {"end": round(t, 3), "wpm": round(len(words) / t * 60), "words": words, "lines": lines, "heard": heard, "takes": log}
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
