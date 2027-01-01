import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';

const ease = (x) => 1 - (1 - x) ** 3;
const cl = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const stroke = (w, c = '#0b0705') => ({ WebkitTextStroke: `${w}px ${c}`, paintOrder: 'stroke fill', strokeLinejoin: 'round' });

/** gentle captions: words fade up in reading order, the spoken word warms to gold and nothing bounces */
const Gentle = ({ groups, sub, t }) => {
  const g = groups.find((x) => t >= x.s && t < x.e); if (!g) return null; const out = interpolate(t, [g.e - 0.12, g.e], [1, 0], cl);
  return (<div style={{ position: 'absolute', left: 90, right: 130, top: g.y ?? sub.y, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: 'Nunito', fontWeight: 900, fontSize: sub.fontSize, lineHeight: 1.16, letterSpacing: '-0.005em', wordSpacing: '.1em', opacity: Math.max(out, 0.001) }}>
    {g.words.map((w, i) => { const p = interpolate(t, [w.s - 0.12, w.s + 0.12], [0, 1], { ...cl, easing: ease }), hot = w.hot ? p : 0; return (<React.Fragment key={i}><span style={{ display: 'inline-block', opacity: p, transform: `translateY(${(1 - p) * 12}px)`, color: `color-mix(in srgb, ${w.color ?? sub.highlight} ${Math.round(hot * 100)}%, #fff)`, ...stroke(sub.outline, '#120d0b'), filter: 'drop-shadow(0 5px 7px rgba(0,0,0,.5))' }}>{w.w}</span>{i < g.words.length - 1 ? ' ' : ''}</React.Fragment>); })}
  </div>);
};
const Captions = ({ groups, sub, t, fps }) => {
  const g = groups.find((x) => t >= x.s && t < x.e); if (!g) return null;
  return (
    <div style={{ position: 'absolute', left: 90, right: 130, top: g.y ?? sub.y, transform: 'translateY(-50%)', textAlign: 'center', fontFamily: 'Nunito', fontWeight: 900, fontSize: sub.fontSize, lineHeight: 1.12, letterSpacing: '-0.01em', wordSpacing: '.1em' }}>
      {g.words.map((w, i) => {
        const p = spring({ frame: (t - w.s + 0.05) * fps, fps, config: { damping: 11, stiffness: 240, mass: 0.55 } }), on = t >= w.s - 0.05, now = t >= w.s - 0.05 && t < w.e;
        return (<React.Fragment key={i}><span style={{ display: 'inline-block', opacity: on ? 1 : 0.42, transform: on ? `translateY(${(1 - p) * 16}px) scale(${(0.8 + 0.2 * p) * (now ? 1.05 : 1)})` : 'scale(.94)', color: w.hot && on ? (w.color ?? sub.highlight) : '#fff', ...stroke(sub.outline), filter: 'drop-shadow(0 6px 5px rgba(0,0,0,.45))' }}>{w.w}</span>{i < g.words.length - 1 ? ' ' : ''}</React.Fragment>);
      })}
    </div>);
};

const Slab = ({ children, size, color, p, w = 14 }) => (<div style={{ fontFamily: 'Alfa Slab One', fontSize: size, lineHeight: 1.0, color, ...stroke(w), opacity: p > 0.02 ? 1 : 0, transform: `scale(${interpolate(p, [0, 1], [1.9, 1])})`, filter: 'drop-shadow(0 12px 10px rgba(0,0,0,.5))', whiteSpace: 'nowrap' }}>{children}</div>);
/** kinetic headline: lines [{t, size, hot, at}] slam in one after another */
const Title = ({ c, t, fps, accent }) => {
  const out = interpolate(t, [c.end - 0.18, c.end], [1, 0], cl), k = t - c.start;
  return (<div style={{ position: 'absolute', left: 60, right: 60, top: c.y ?? 290, textAlign: 'center', opacity: out, transform: `scale(${1 + k * 0.012 + (1 - out) * 0.12})`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
    {c.lines.map((l, i) => <Slab key={i} size={l.size} color={l.color ?? (l.hot ? accent : '#fff6e2')} p={spring({ frame: (k - (l.at ?? i * 0.13)) * fps, fps, config: { damping: 14, stiffness: 260, mass: 0.6 } }) * (k >= (l.at ?? i * 0.13) ? 1 : 0)}>{l.t}</Slab>)}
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
const SERIF = { fontFamily: 'Old Standard TT', fontWeight: 700, color: '#f8ecd2', textShadow: '0 3px 6px rgba(8,12,24,.85), 0 6px 34px rgba(8,12,24,.75), 0 0 90px rgba(8,12,24,.5)' };
const Rule = ({ w, k, accent }) => (<svg width={w} height="22" viewBox={`0 0 ${w} 22`} style={{ display: 'block', margin: '0 auto', filter: 'drop-shadow(0 2px 5px rgba(8,12,24,.8))' }}><g opacity={Math.min(1, k * 2)}><rect x={w / 2 - (w / 2) * k} y="9.5" width={Math.max(0, (w / 2) * k - 20)} height="3" fill={accent} /><rect x={w / 2 + 20} y="9.5" width={Math.max(0, (w / 2) * k - 20)} height="3" fill={accent} /><path d={`M${w / 2} 2 l9 9 l-9 9 l-9 -9 z`} fill={accent} /></g></svg>);
/** elegant key fact: lines [{t, size, at, hot}] rise softly between two gilt rules */
const Stat = ({ c, t, accent }) => {
  const k = t - c.start, out = interpolate(t, [c.end - 0.35, c.end], [1, 0], cl), r = interpolate(k, [0, 0.7], [0, 1], { ...cl, easing: ease });
  return (<div style={{ position: 'absolute', left: 60, right: 60, top: c.y ?? 300, textAlign: 'center', opacity: out }}>{c.shade ? <div style={{ position: 'absolute', left: -60, right: -60, top: -190, bottom: -190, opacity: r * c.shade, background: 'radial-gradient(ellipse 62% 50% at 50% 50%, rgba(10,18,34,.92), rgba(10,18,34,.55) 45%, rgba(10,18,34,0) 100%)' }} /> : null}<div style={{ position: 'relative' }}><Rule w={c.w ?? 560} k={r} accent={accent} />
    {c.lines.map((l, i) => { const at = l.at ?? i * 0.2, p = interpolate(k, [at, at + 0.5], [0, 1], { ...cl, easing: ease }); return (<div key={i} style={{ ...SERIF, fontSize: l.size ?? 104, lineHeight: 1.12, letterSpacing: `${0.03 + 0.05 * p}em`, marginRight: `-${0.03 + 0.05 * p}em`, whiteSpace: 'nowrap', color: l.hot ? accent : SERIF.color, opacity: p, transform: `translateY(${(1 - p) * 26}px)` }}>{l.t}</div>); })}
    <Rule w={c.w ?? 560} k={r} accent={accent} /></div></div>);
};
/** small channel mark: open-book glyph and spaced capitals */
const Brand = ({ c, t, accent }) => { const o = interpolate(t, [c.start, c.start + 0.5, c.end - 0.4, c.end], [0, c.opacity ?? 0.9, c.opacity ?? 0.9, 0], cl); return (<div style={{ position: 'absolute', left: 0, right: 0, top: c.y ?? 1510, textAlign: 'center', opacity: o }}><svg width="64" height="44" viewBox="0 0 64 44" style={{ display: 'block', margin: '0 auto 10px', filter: 'drop-shadow(0 2px 5px rgba(8,12,24,.8))' }}><path d="M32 9 C24 2 12 2 4 5 V36 C12 33 24 33 32 40 C40 33 52 33 60 36 V5 C52 2 40 2 32 9 Z M32 9 V40" fill="rgba(16,26,46,.45)" stroke={accent} strokeWidth="3.4" strokeLinejoin="round" /></svg><div style={{ ...SERIF, fontSize: 36, letterSpacing: '.3em', marginRight: '-.3em' }}>{c.text.toUpperCase()}</div></div>); };
/** mechanical count that rolls from one number down to another, landing when lines[0].at is reached */
const Counter = ({ c, t, accent }) => {
  const k = t - c.start, at = c.lines[0].at, u = Math.min(1, Math.max(0, k / at)), n = Math.round(c.from + (c.to - c.from) * (1 - (1 - u) ** 1.6)), done = k >= at, f = done ? 1 : 0.82 + 0.18 * Math.abs(Math.cos(k * 30)), o = interpolate(t, [c.start, c.start + 0.15, c.end - 0.15, c.end], [0, 1, 1, 0], cl), b = done ? 1 + 0.16 * Math.exp(-(k - at) * 9) : 1;
  return (<div style={{ position: 'absolute', left: 0, right: 0, top: c.y ?? 230, display: 'flex', justifyContent: 'center', opacity: o, transform: `scale(${b})` }}><div style={{ display: 'flex', alignItems: 'center', gap: 26, padding: '22px 34px', borderRadius: 34, background: 'linear-gradient(#22304f,#121a2e)', border: `6px solid ${accent}`, boxShadow: '0 18px 34px rgba(0,0,0,.45)' }}>
    <span style={{ fontFamily: 'Alfa Slab One', fontSize: 82, lineHeight: 1, color: '#fff6e2' }}>{c.label}</span><span style={{ fontFamily: 'Alfa Slab One', fontSize: 150, lineHeight: 1, width: 130, height: 168, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 18, background: 'linear-gradient(#0a0f1c 49.4%,#000 49.6%,#141c30 50.4%)', color: done ? accent : '#fff' }}><span style={{ transform: `scaleY(${f})` }}>{n}</span></span></div></div>);
};
const KIND = { counter: Counter, stat: Stat, brand: Brand, title: Title, slam: Slam, place: Place, dial: Dial };
export const Overlay = ({ captions = [], cards = [], subtitles, branding }) => {
  const f = useCurrentFrame(), { fps, width } = useVideoConfig(), t = f / fps;
  return (<div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, transform: `scale(${width / 1080})`, transformOrigin: '0 0' }}>
    <AbsoluteFill style={{ background: 'linear-gradient(rgba(10,5,2,.0) 58%, rgba(10,5,2,.28) 72%, rgba(10,5,2,.12) 100%)' }} />
    {cards.map((c, i) => { const K = KIND[c.kind]; return t >= c.start && t < c.end ? <K key={i} c={c} t={t} fps={fps} accent={branding.accent} /> : null; })}
    {subtitles.style === 'gentle' ? <Gentle groups={captions} sub={subtitles} t={t} /> : null}{subtitles.style === 'gentle' ? null : <Captions groups={captions} sub={subtitles} t={t} fps={fps} />}</div>);
};
