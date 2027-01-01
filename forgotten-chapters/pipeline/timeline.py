"""Turns config + measured narration into absolute times. Anchors used anywhere in the config:
  "line"          start of a narration line       "line:3"  start of its 4th word (0-based)
  "line:end"      end of the line                 "end"     end of the video            each may take +/-seconds
Inside a shot, "@anchor" resolves to seconds relative to that shot's start; plain numbers are already relative."""
import re


def build(cfg, narr):
    lines = {l["id"]: l for l in narr["lines"]}
    words = {}
    for w in narr["words"]: words.setdefault(w["line"], []).append(w)
    fps = cfg["export"]["fps"]
    D = round((narr["end"] + cfg["duration"]["tail"]) * fps) / fps

    def T(a):
        if isinstance(a, (int, float)): return float(a)
        m = re.fullmatch(r"([\w]+)(?::(\w+))?([+-][\d.]+)?", a)
        if not m: raise ValueError(f"bad anchor: {a}")
        n, k, off = m[1], m[2], float(m[3] or 0)
        if n == "end": return D + off
        if n not in lines: raise ValueError(f"anchor '{a}': no narration line '{n}'")
        base = lines[n]["s"] if k is None else lines[n]["e"] if k == "end" else words[n][int(k)]["s"]
        return base + off

    def rel(v, t0):
        if isinstance(v, str) and v.startswith("@"): return round(T(v[1:]) - t0, 3)
        if isinstance(v, list): return [rel(x, t0) for x in v]
        if isinstance(v, dict): return {k: rel(x, t0) for k, x in v.items()}
        return v

    snap = lambda t: round(t * fps) / fps
    starts = [snap(T(s["at"])) for s in cfg["shots"]] + [D]
    shots, cues = [], []
    for i, s in enumerate(cfg["shots"]):
        t0, t1 = starts[i], starts[i + 1]
        if t1 - t0 < 0.2: raise ValueError(f"shot {i} ({s['scene']}) lasts only {t1 - t0:.2f}s")
        o = {"scene": s["scene"], "start": t0, "end": t1, "build": rel(s.get("build", {}), t0), "params": rel(s.get("params", {}), t0)}
        if "transition" in s: o["transition"] = s["transition"]
        if "flashes" in s: o["flashes"] = rel(s["flashes"], t0)
        if s.get("loopIn"): o["offset"] = -(t1 - t0)
        shots.append(o)
        for q in rel(s.get("sfx", []), t0): cues.append({**q, "t": round(t0 + q["at"], 3), "dur": round(t1 - t0 - q["at"] + 0.25, 3)})
    cards = []
    for c in cfg.get("cards", []):
        t0 = T(c["at"]); cards.append({**{k: v for k, v in c.items() if k not in ("at", "until", "lines")}, "start": round(t0, 3), "end": round(T(c["until"]), 3), "lines": rel(c.get("lines", []), t0)})
    # caption groups: 2-5 words, never across lines, break at punctuation
    sub, caps = cfg["subtitles"], []
    for L in cfg["narration"]:
        ws, g, groups = words[L["id"]], [], []
        for w in ws:
            if g and (len(g) >= sub["maxWords"] or len(" ".join(x["w"] for x in g + [w])) > sub["maxChars"]): groups.append(g); g = []
            g.append(w)
            if w["w"][-1] in ",.…;:?!" and len(g) >= 2: groups.append(g); g = []
        if g:
            if len(g) == 1 and groups and len(groups[-1]) < 5 and len(" ".join(x["w"] for x in groups[-1] + g)) <= sub["maxChars"] + 1: groups[-1] += g
            else: groups.append(g)
        # avoid an orphan first/last word where the neighbour can spare one
        for a, b in zip(groups, groups[1:]):
            if len(b) == 1 and len(a) > 2: b.insert(0, a.pop())
        for j, g in enumerate(groups):
            e = groups[j + 1][0]["s"] - 0.05 if j + 1 < len(groups) else lines[L["id"]]["e"] + 0.22
            caps.append({"s": round(g[0]["s"] - 0.05, 3), "e": round(e, 3), "words": g, "show": L.get("caption", True), **({"y": L["captionY"]} if "captionY" in L else {})})
    hue = sub.get("colors", {})   # optional word colours, e.g. {"puma": "#ff5b4d"}
    for c in caps: c["words"] = [{**w, "color": hue[k]} if (k := re.sub(r"\W", "", w["w"]).lower()) in hue else w for w in c["words"]]
    for a, b in zip(caps, caps[1:]): a["e"] = min(a["e"], b["s"])
    mus = cfg["music"]; music = {**mus, "intensity": [[T(a), v] for a, v in mus.get("intensity", [])], "sections": [[T(a), v] for a, v in mus.get("sections", [])], "silence": [[T(a), T(b)] for a, b in mus.get("silence", [])]}
    return {"duration": D, "shots": shots, "cards": cards, "captions": [c for c in caps if c["show"]], "srt": caps, "cues": cues, "music": music,
            "subtitles": sub, "branding": cfg["branding"], "export": cfg["export"]}


def srt(tl):
    f = lambda t: f"{int(t//3600):02d}:{int(t%3600//60):02d}:{int(t%60):02d},{int(round(t%1*1000))%1000:03d}"
    return "\n".join(f"{i}\n{f(c['s'])} --> {f(c['e'])}\n{' '.join(w['w'] for w in c['words'])}\n" for i, c in enumerate(tl["srt"], 1))
