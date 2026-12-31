"""Automatic checks on a finished short: format, loudness, blank/frozen footage, caption sync, speech clarity in the final mix."""
import difflib, json, re, subprocess, sys
from pathlib import Path
import numpy as np
ROOT = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT / "pipeline"))
import narrate
slug = sys.argv[1]; c = ROOT / ".cache" / slug; f = ROOT / "output" / slug / f"{slug}.mp4"; tl = json.loads((c / "timeline.json").read_text()); cfg = json.loads((ROOT / f"projects/{slug}/config.json").read_text()); ex = tl["export"]; bad = 0
def check(n, ok, d):
    global bad; bad += not ok; print(f"  {'PASS' if ok else 'FAIL'}  {n}: {d}")
sh = lambda *a: subprocess.run([str(x) for x in a], capture_output=True, text=True)
p = json.loads(sh("ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", f).stdout); v = next(s for s in p["streams"] if s["codec_type"] == "video"); a = next(s for s in p["streams"] if s["codec_type"] == "audio"); D = float(p["format"]["duration"])
print("[qc]", f.name); check("video", (v["codec_name"], v["width"], v["height"], v["r_frame_rate"]) == ("h264", ex["width"], ex["height"], f"{ex['fps']}/1"), f"{v['codec_name']} {v['width']}x{v['height']} {v['r_frame_rate']} {v['pix_fmt']}"); check("audio", a["codec_name"] == "aac", f"{a['codec_name']} {a['sample_rate']} Hz"); check("duration", cfg["duration"]["min"] <= D <= cfg["duration"]["max"], f"{D:.2f}s"); check("frames", abs(int(v["nb_frames"]) - round(tl["duration"] * ex["fps"])) <= 1, v["nb_frames"]); print("  size", round(int(p["format"]["size"]) / 1e6, 1), "MB")
e = sh("ffmpeg", "-hide_banner", "-i", f, "-vf", "scale=270:-2,blackdetect=d=0.05:pix_th=0.06:pic_th=0.97,freezedetect=n=0.0007:d=0.4", "-af", "ebur128=peak=true", "-f", "null", "-").stderr
check("no blank footage", "black_start" not in e, re.findall(r"black_start:\S+", e) or "none"); check("no frozen footage", "freeze_start" not in e, re.findall(r"freeze_start: \S+", e) or "none")
I, tp = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", e)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", e)[-1]); check("loudness", abs(I - ex["loudness"]) < 1.2, f"{I} LUFS"); check("no clipping", tp <= -0.5, f"true peak {tp} dBTP")
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True).stdout; y = np.frombuffer(raw, np.float32); rec = narrate.recogniser(); words = json.loads((c / "words.json").read_text()); hit = tot = 0; off = []
for L in words["lines"]:
    s = max(0, L["s"] - .15); h, _ = narrate.heard_words(rec, y[int(s * 16000):int((L["e"] + .15) * 16000)], 16000); say = [narrate.norm(w) for w in re.split(r"[\s\-]+", next(n for n in cfg["narration"] if n["id"] == L["id"]).get("say") or next(n for n in cfg["narration"] if n["id"] == L["id"])["text"]) if narrate.norm(w)]
    for b in difflib.SequenceMatcher(None, say, [x[0] for x in h], autojunk=False).get_matching_blocks(): hit += b.size
    tot += len(say); disp = [(narrate.norm(w["w"]), w["s"]) for w in words["words"] if w["line"] == L["id"]]
    for b in difflib.SequenceMatcher(None, [d[0] for d in disp], [x[0] for x in h], autojunk=False).get_matching_blocks(): off += [h[b.b + k][1] + s - disp[b.a + k][1] for k in range(b.size)]
check("speech understood over music and effects", hit / tot > .9, f"{hit}/{tot} words recognised in the final mix"); check("caption sync", np.percentile(np.abs(off), 95) < .15, f"median {np.median(off)*1000:+.0f} ms, 95% within {np.percentile(np.abs(off),95)*1000:.0f} ms")
sheet = c / "contact.jpg"; t = [(s["start"] + (s["end"] - s["start"]) * k) for s in tl["shots"] for k in (.3, .75)]; sel = "+".join(f"eq(n\\,{int(x*ex['fps'])})" for x in t); sh("ffmpeg", "-y", "-v", "error", "-i", f, "-vf", f"select='{sel}',scale=240:-2,tile=10x{-(-len(t)//10)}", "-frames:v", "1", "-vsync", "0", sheet); print("  contact sheet:", sheet); sys.exit(1 if bad else 0)
