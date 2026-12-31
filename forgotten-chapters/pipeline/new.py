"""python pipeline/new.py <slug> "<Title>": copies the topic-neutral template into projects/<slug>."""
import json, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent; slug, title = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else sys.argv[1]; d = R / "projects" / slug
if d.exists(): sys.exit(f"{d} already exists")
c = json.loads((R / "projects/_template/config.json").read_text()); c.update(slug=slug, title=title); d.mkdir(parents=True); (d / "config.json").write_text(json.dumps(c, indent=1, ensure_ascii=False)); print(f"Edit {d}/config.json, then: npm run make -- {slug} --audio-only")
