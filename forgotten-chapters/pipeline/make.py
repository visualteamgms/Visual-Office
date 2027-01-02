"""One command: config -> finished short.   python pipeline/make.py <slug> [--audio-only] [--stills t1,t2]"""
import json, subprocess, sys, shutil
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT / "pipeline"))
import config, narrate, timeline, audio

def main():
    a = sys.argv[1:]; slug = a[0]; cfg = config.load(slug); c = ROOT / ".cache" / slug; c.mkdir(parents=True, exist_ok=True); out = ROOT / "output" / slug; out.mkdir(parents=True, exist_ok=True)
    key = json.dumps([cfg["voice"], cfg["narration"], cfg.get("lead")]) + (ROOT / "pipeline/narrate.py").read_text(); kf = c / "voice.key"
    if kf.exists() and kf.read_text() == key and (c / "words.json").exists(): narr = json.loads((c / "words.json").read_text())
    else: print("[make] narrating"); narr = narrate.run(cfg, c); kf.write_text(key)
    bad = [h for h in narr["heard"] if h["match"] < .75]
    if bad: print("[make] WARNING: hard to understand, consider rewording:", bad)
    tl = timeline.build(cfg, narr); (c / "timeline.json").write_text(json.dumps(tl, indent=1, ensure_ascii=False)); D = tl["duration"]; lo, hi = cfg["duration"]["min"], cfg["duration"]["max"]
    print(f"[make] duration {D:.2f}s, {len(tl['shots'])} shots");
    if "pace" in cfg:
        w, p = narr["wpm"], cfg["pace"]; print(f"[make] pace {w} words per minute including pauses")
        if not p["min"] <= w <= p["max"]: sys.exit(f"[make] pace must be {p['min']}-{p['max']} wpm: change voice.speed, pauses or the script")
    if not lo <= D <= hi: sys.exit(f"[make] {D:.1f}s is outside {lo}-{hi}s: edit the narration, pauses or speed")
    if "--stills" in a: return subprocess.run(["node", "pipeline/still.mjs", c / "timeline.json", c / "stills", a[a.index("--stills") + 1], "0.5"], cwd=ROOT, check=True)
    print("[make] sound", audio.run_mix(tl, cfg, c)); (out / f"{slug}.srt").write_text(timeline.srt(tl)); shutil.copy(c / "narration.wav", out / "narration.wav")
    if "--audio-only" in a: return
    subprocess.run(["node", "pipeline/render.mjs", c / "timeline.json", c, out / f"{slug}.mp4"], cwd=ROOT, check=True); subprocess.run([sys.executable, "pipeline/qc.py", slug], cwd=ROOT, check=True)
if __name__ == "__main__": main()
