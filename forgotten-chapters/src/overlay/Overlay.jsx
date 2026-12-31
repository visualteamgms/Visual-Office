import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';

const cl = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const stroke = (w, c = '#0b0705') => ({ WebkitTextStroke: `${w}px ${c}`, paintOrder: 'stroke fill', strokeLinejoin: 'round' });

const Captions = ({ groups, sub, t, fps }) => {
  const g = groups.find((x) => t >= x.s && t < x.e); if (!g) return null;
  return (
    <div style={{ position: 'absolute', left: 90, right: 130, top: g.y ?? sub.y, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: 'Nunito', fontWeight: 900, fontSize: sub.fontSize, lineHeight: 1.12, letterSpacing: '-0.01em', wordSpacing: '.1em' }}>
      {g.words.map((w, i) => {
        const p = spring({ frame: (t - w.s + 0.05) * fps, fps, config: { damping: 11, stiffness: 240, mass: 0.55 } }), on = t >= w.s - 0.05, now = t >= w.s - 0.05 && t < w.e;
        return (<React.Fragment key={i}><span style={{ display: 'inline-block', opacity: on ? 1 : 0.42, transform: on ? `translateY(${(1 - p) * 16}px) scale(${(0.8 + 0.2 * p) * (now ? 1.05 : 1)})` : 'scale(.94)', color: w.hot && on ? sub.highlight : '#fff', ...stroke(sub.outline), filter: 'drop-shadow(0 6px 5px rgba(0,0,0,.45))' }}>{w.w}</span>{i < g.words.length - 1 ? ' ' : ''}</React.Fragment>);
      })}
    </div>);
};

const Slab = ({ children, size, color, p, w = 14 }) => (<div style={{ fontFamily: 'Alfa Slab One', fontSize: size, lineHeight: 1.0, color, ...stroke(w), opacity: p > 0.02 ? 1 : 0, transform: `scale(${interpolate(p, [0, 1], [1.9, 1])})`, filter: 'drop-shadow(0 12px 10px rgba(0,0,0,.5))', whiteSpace: 'nowrap' }}>{children}</div>);
/** kinetic headline: lines [{t, size, hot, at}] slam in one after another */
const Title = ({ c, t, fps, accent }) => {
  const out = interpolate(t, [c.end - 0.18, c.end], [1, 0], cl), k = t - c.start;
  return (<div style={{ position: 'absolute', left: 60, right: 60, top: c.y ?? 290, textAlign: 'center', opacity: out, transform: `scale(${1 + k * 0.012 + (1 - out) * 0.12})`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
    {c.lines.map((l, i) => <Slab key={i} size={l.size} color={l.hot ? accent : '#fff6e2'} p={spring({ frame: (k - (l.at ?? i * 0.13)) * fps, fps, config: { damping: 14, stiffness: 260, mass: 0.6 } }) * (k >= (l.at ?? i * 0.13) ? 1 : 0)}>{l.t}</Slab>)}
  </div>);
};
const Slam = ({ c, t, fps }) => {
  const out = interpolate(t, [c.end - 0.15, c.end], [1, 0], cl), k = t - c.start;
  return (<><AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 32%, rgba(10,4,2,.15), rgba(10,4,2,.62))', opacity: out * interpolate(k, [0, 0.12], [0, 1], cl) }} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: c.y ?? 330, textAlign: 'center', opacity: out }}>
      {c.lines.map((l, i) => { const q = k - l.at, p = q < 0 ? 0 : interpolate(q, [0, 0.1], [0, 1], cl), sh = q > 0.08 ? Math.exp(-(q - 0.08) * 11) : 0; return (<div key={i} style={{ fontFamily: 'Alfa Slab One', fontSize: l.size, lineHeight: 0.98, color: l.hot ? '#e23b2b' : '#fff3dc', ...stroke(20), opacity: p, transform: `translate(${Math.sin(q * 95) * 15 * sh}px,${Math.cos(q * 110) * 12 * sh}px) scale(${interpolate(p, [0, 1], [3.1, 1]) + Math.max(0, q) * 0.02}) rotate(${-2.2 * p}deg)`, filter: 'drop-shadow(0 16px 14px rgba(0,0,0,.6))' }}>{l.t}</div>); })}
    </div></>);
};
const Place = ({ c, t }) => {
  const k = t - c.start, o = interpolate(t, [c.end - 0.25, c.end], [1, 0], cl), r = interpolate(k, [0, 0.45], [0, 1], { ...cl, easing: (x) => 1 - (1 - x) ** 3 });
  return (<div style={{ position: 'absolute', left: 0, right: 0, top: c.y ?? 350, textAlign: 'center', opacity: o, fontFamily: 'Old Standard TT', color: '#fff4dc', textShadow: '0 4px 22px rgba(20,8,0,.85), 0 2px 5px rgba(0,0,0,.8)' }}>
    <div style={{ height: 4, width: 620 * r, background: '#fff4dc', margin: '0 auto 14px', boxShadow: '0 2px 8px rgba(0,0,0,.6)' }} /><div style={{ fontWeight: 700, fontSize: 128, lineHeight: 1, letterSpacing: `${0.02 + 0.1 * r}em`, marginRight: `-${0.02 + 0.1 * r}em`, clipPath: `inset(-20% ${50 - 52 * r}% -20% ${50 - 52 * r}%)` }}>{c.lines[0].t}</div>
    <div style={{ fontWeight: 700, fontSize: 92, lineHeight: 1.15, letterSpacing: '.16em', marginRight: '-.16em', opacity: interpolate(k, [0.3, 0.5], [0, 1], cl) }}>{c.lines[1]?.t}</div><div style={{ height: 4, width: 620 * r, background: '#fff4dc', margin: '8px auto 0', boxShadow: '0 2px 8px rgba(0,0,0,.6)' }} /></div>);
};
/** engraved dial that sweeps a coloured wedge from one time towards another without printing a disputed minute count */
const Dial = ({ c, t, accent }) => {
  const k = t - c.start, o = interpolate(k, [0, 0.25], [0, 1], cl) * interpolate(t, [c.end - 0.2, c.end], [1, 0], cl), u = interpolate(k, [0.25, c.sweep ?? 2.4], [0, 1], { ...cl, easing: (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2) }), m = c.minutes * u, a = (m / 60) * 360, H = ((c.hour + m / 60) / 12) * 360, P = (d, r) => [Math.sin((d * Math.PI) / 180) * r, -Math.cos((d * Math.PI) / 180) * r];
  return (<svg viewBox="-210 -210 420 420" style={{ position: 'absolute', left: 540 - 230, top: c.y ?? 250, width: 460, height: 460, opacity: o, transform: `scale(${0.85 + 0.15 * o})`, filter: 'drop-shadow(0 14px 22px rgba(0,0,0,.55))' }}>
    <circle r="200" fill="#caa055" /><circle r="190" fill="#3a2413" /><circle r="183" fill="#f3e7c9" /><path d={`M0 0 L0 -176 A176 176 0 ${a > 180 ? 1 : 0} 1 ${P(a, 176).join(' ')} Z`} fill={accent} opacity=".88" />
    {Array.from({ length: 60 }, (_, i) => { const [x, y] = P(i * 6, 178), [X, Y] = P(i * 6, i % 5 ? 168 : 158); return <line key={i} x1={x} y1={y} x2={X} y2={Y} stroke="#23170d" strokeWidth={i % 5 ? 2 : 6} />; })}
    {['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].map((n, i) => { const [x, y] = P(i * 30, 134); return <text key={n} x={x} y={y + 11} textAnchor="middle" fontFamily="Old Standard TT" fontWeight="700" fontSize="32" fill="#23170d">{n}</text>; })}
    <g transform={`rotate(${H})`}><path d="M-6 18 L6 18 L4 -86 L0 -100 L-4 -86 Z" fill="#23170d" /></g><g transform={`rotate(${a})`}><path d="M-4.5 26 L4.5 26 L3 -138 L0 -152 L-3 -138 Z" fill="#23170d" /></g><circle r="10" fill="#caa055" stroke="#23170d" strokeWidth="3" /></svg>);
};
const KIND = { title: Title, slam: Slam, place: Place, dial: Dial };
export const Overlay = ({ captions = [], cards = [], subtitles, branding }) => {
  const f = useCurrentFrame(), { fps, width } = useVideoConfig(), t = f / fps;
  return (<div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transform: `scale(${width / 1080})`, transformOrigin: '0 0' }}>
    <AbsoluteFill style={{ background: 'linear-gradient(rgba(10,5,2,.0) 58%, rgba(10,5,2,.28) 72%, rgba(10,5,2,.12) 100%)' }} />
    {cards.map((c, i) => { const K = KIND[c.kind]; return t >= c.start && t < c.end ? <K key={i} c={c} t={t} fps={fps} accent={branding.accent} /> : null; })}
    <Captions groups={captions} sub={subtitles} t={t} fps={fps} /></div>);
};
