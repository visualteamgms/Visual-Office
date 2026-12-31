"""python pipeline/thumb.py <slug>: renders the cover described by config.thumbnail."""
import json, shutil, subprocess, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "pipeline")); import config; slug = sys.argv[1]; c = config.load(slug); th = c["thumbnail"]; k = R / ".cache" / slug / "thumb"; shutil.rmtree(k, ignore_errors=True); k.mkdir(parents=True); o = R / "output" / slug; o.mkdir(parents=True, exist_ok=True)
(k / "p.json").write_text(json.dumps({"duration": 4, "shots": [{"start": 0, "end": 4, **th["shot"]}], "captions": [], "cards": [{"kind": th.get("kind", "title"), "w": th.get("w", 700), "shade": th.get("shade", 0), "start": max(0, th["time"] - 1.2), "end": 9, "y": th.get("y", 215), "lines": th["lines"]}], "subtitles": c["subtitles"], "branding": c["branding"], "export": c["export"]}))
subprocess.run(["node", "pipeline/still.mjs", k / "p.json", k / "s", str(th["time"]), "1"], cwd=R, check=True); shutil.copy(next((k / "s").glob("*.jpg")), o / "thumbnail.jpg"); print("wrote", o / "thumbnail.jpg")
