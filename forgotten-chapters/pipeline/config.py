"""Loads projects/<slug>/config.json. A "template" key pulls in templates/<name>.json; the project's own values win."""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent


def merge(base, over):
    if isinstance(base, dict) and isinstance(over, dict): return {**base, **{k: merge(base[k], v) if k in base else v for k, v in over.items()}}
    return over


def load(slug):
    f = ROOT / "projects" / slug / "config.json"
    if not f.exists(): sys.exit(f"No such project: {f}")
    c = json.loads(f.read_text())
    if "template" in c:
        t = ROOT / "templates" / f"{c['template']}.json"
        if not t.exists(): sys.exit(f"Unknown template '{c['template']}': have {[p.stem for p in (ROOT / 'templates').glob('*.json')]}")
        c = merge(json.loads(t.read_text())["settings"], c)
    return c
