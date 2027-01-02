// node pipeline/render.mjs <timeline.json> <cacheDir> <out.mp4> - renders shot by shot; unchanged shots are reused from cache.
import { bundle } from '@remotion/bundler'; import { selectComposition, renderMedia, openBrowser } from '@remotion/renderer'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
import { browserOpts } from './browser.mjs';
const [, , tlFile, cache, out] = process.argv; const tl = JSON.parse(fs.readFileSync(tlFile)); const { cues, srt, music, ...inputProps } = tl; const seg = path.join(cache, 'segments'); fs.mkdirSync(seg, { recursive: true });
const read = (d) => fs.readdirSync(d).filter((f) => /\.jsx?$/.test(f)).sort().map((f) => fs.readFileSync(path.join(d, f), 'utf8')).join(''); const common = read('src') + read('src/engine') + read('src/overlay'); const fps = tl.export.fps, F = (t) => Math.round(t * fps);
const jobs = tl.shots.map((s, i) => { const near = tl.shots.slice(Math.max(0, i - 1), i + 2), a = F(s.start), b = F(s.end) - 1; const cut = (x) => x.filter((c) => (c.end ?? c.e) >= s.start - 0.05 && (c.start ?? c.s) <= s.end + 0.05); const h = crypto.createHash('sha1').update(JSON.stringify([near, cut(tl.captions), cut(tl.cards), tl.subtitles, tl.branding, tl.export, a, b]) + common + near.map((x) => fs.readFileSync(`src/scenes/${x.scene}.js`, 'utf8')).join('')).digest('hex').slice(0, 12); return { i, a, b, scene: s.scene, file: path.join(seg, `${String(i).padStart(2, '0')}-${h}.mp4`) }; });
const todo = jobs.filter((j) => !fs.existsSync(j.file)); console.log(`[render] ${jobs.length} shots, ${todo.length} to render`);
if (todo.length) {
  const serveUrl = await bundle({ entryPoint: path.resolve('src/index.jsx'), publicDir: path.resolve('public') });
  // One browser per worker: software WebGL serialises tabs that share a GPU process, separate browsers scale across cores.
  const workers = +(process.env.WORKERS ?? Math.max(1, Math.min(8, os.cpus().length - 1)));
  // Split long shots so every worker stays busy until the end.
  const parts = todo.flatMap((j) => { const n = j.b - j.a + 1, k = Math.max(1, Math.round(n / 24)); j.left = k; j.t0 = Date.now(); j.parts = Array.from({ length: k }, (_, q) => ({ j, q, a: j.a + Math.floor((n * q) / k), b: j.a + Math.floor((n * (q + 1)) / k) - 1, file: j.file.replace('.mp4', `.${q}.part.mp4`) })); return j.parts; });
  let next = 0, done = 0; const total = parts.reduce((s, p) => s + p.b - p.a + 1, 0), T0 = Date.now();
  await Promise.all(Array.from({ length: workers }, async () => {
    let br, comp; const open = async () => { br = await openBrowser('chrome', browserOpts); comp = await selectComposition({ serveUrl, id: 'short', inputProps, puppeteerInstance: br, timeoutInMilliseconds: 240000, ...browserOpts }); }; await open();
    while (next < parts.length) {
      const p = parts[next++], j = p.j;
      if (!fs.existsSync(p.file)) for (let a = 1; ; a++) try { const tmp = p.file.replace('.part.mp4', '.tmp.mp4'); await renderMedia({ composition: comp, serveUrl, inputProps, puppeteerInstance: br, codec: 'h264', crf: 9, x264Preset: 'veryfast', pixelFormat: 'yuv420p', colorSpace: 'bt709', imageFormat: 'jpeg', jpegQuality: 97, muted: true, frameRange: [p.a, p.b], concurrency: 1, outputLocation: tmp, timeoutInMilliseconds: 240000, ...browserOpts }); fs.renameSync(tmp, p.file); break; } catch (e) { console.log(`[render] shot ${j.i} attempt ${a} failed: ${String(e).slice(0, 300)}`); if (a >= 3) process.exit(1); await br.close({ silent: true }).catch(() => {}); await open(); }
      done += p.b - p.a + 1;
      if (!--j.left) { const l = j.file + '.txt'; fs.writeFileSync(l, j.parts.map((q) => `file '${path.resolve(q.file)}'`).join('\n')); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', l, '-c', 'copy', j.file]); fs.unlinkSync(l); j.parts.forEach((q) => fs.unlinkSync(q.file)); const el = (Date.now() - T0) / 1000; console.log(`[render] shot ${j.i} ${j.scene} done | ${done}/${total} frames, ${(done / el).toFixed(2)} fps, ~${Math.round(((total - done) * el) / done / 60)} min left`); }
    }
    await br.close({ silent: true });
  }));
}
const list = path.join(cache, 'segments.txt'); fs.writeFileSync(list, jobs.map((j) => `file '${path.resolve(j.file)}'`).join('\n')); const x = tl.export;
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', path.join(cache, 'mix.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(x.crf), '-maxrate', x.maxrate ?? '12M', '-bufsize', '24M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', String(fps), '-g', String(fps * 2), '-c:a', 'aac', '-b:a', x.audioBitrate, '-ar', '48000', '-movflags', '+faststart', '-t', String(tl.duration), out]); console.log('[render] wrote', out); process.exit(0);
