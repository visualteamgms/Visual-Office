import React, { useLayoutEffect, useRef } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Post, TRANSITIONS } from './engine/post.js';
import { SCENES } from './scenes/index.js';

let post; const built = new Map();
function get(shot) {
  const key = shot.scene + JSON.stringify(shot.build ?? {});
  if (!built.has(key)) {
    if (built.size >= 3) { const [k, S] = built.entries().next().value; S.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.isInstancedMesh) o.geometry.dispose(); if (o.shadow?.map) o.shadow.map.dispose(); }); S.scene.environment?.dispose(); built.delete(k); }
    built.set(key, SCENES[shot.scene].build(post.r, shot.build ?? {}));
  } else { const S = built.get(key); built.delete(key); built.set(key, S); }
  return built.get(key);
}
/** Draws the active shot (and the incoming one while a transition runs) for the current frame. */
export const Stage = ({ shots }) => {
  const f = useCurrentFrame(), { fps, width, height } = useVideoConfig(), ref = useRef(null);
  useLayoutEffect(() => {
    if (!post || post.w !== width || post.r.domElement !== ref.current) { built.clear(); post = new Post(ref.current, width, height); }
    const t = f / fps; let i = shots.findIndex((s) => t < s.end); if (i < 0) i = shots.length - 1; const s = shots[i], n = shots[i + 1];
    const draw = (q, k) => { const S = get(q), lt = t - q.start + (q.offset ?? 0); S.update(lt, q.end - q.start + (q.offset ?? 0), q.params ?? {}); post.scene(S, t, k); };
    const inT = (q) => (q?.transition?.dur ?? 0) / 2;
    if (n && t > s.end - inT(n)) { const d = inT(n) * 2; draw(s, 0); draw(n, 1); post.present(TRANSITIONS[n.transition.type], (t - (s.end - inT(n))) / d); }
    else if (i && t < s.start + inT(s)) { const d = inT(s) * 2; draw(shots[i - 1], 0); draw(s, 1); post.present(TRANSITIONS[s.transition.type], (t - s.start + inT(s)) / d); }
    else { draw(s, 0); const fl = (s.flashes ?? []).reduce((a, x) => { const q = t - s.start - x.at; return q >= 0 && q < 0.2 ? Math.max(a, (x.k ?? 0.5) * (1 - q / 0.2) ** 2) : a; }, 0); post.present(0, 0, fl, '#ffe9c4'); }
  }, [f, shots, fps, width, height]);
  return <canvas ref={ref} width={width} height={height} style={{ position: 'absolute', width, height }} />;
};
