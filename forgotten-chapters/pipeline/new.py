"""python pipeline/new.py <slug> "<Title>" [style]: starts projects/<slug>. style is a file in templates/, e.g. soothing-history; without it, the fast classroom style."""
import json, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent; slug, title = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else sys.argv[1]; d = R / "projects" / slug
if d.exists(): sys.exit(f"{d} already exists")
style = sys.argv[3] if len(sys.argv) > 3 else None
if style and not (R / f"templates/{style}.json").exists(): sys.exit(f"Unknown style '{style}'. Available: {', '.join(p.stem for p in (R / 'templates').glob('*.json'))}")
c = {"slug": slug, "title": title, "topic": title, "template": style, **json.loads((R / f"templates/{style}.json").read_text())["starter"]} if style else json.loads((R / "projects/_template/config.json").read_text()); c.update(slug=slug, title=title); d.mkdir(parents=True); (d / "config.json").write_text(json.dumps(c, indent=1, ensure_ascii=False)); print(f"Edit {d}/config.json, then: npm run make -- {slug} --audio-only")
