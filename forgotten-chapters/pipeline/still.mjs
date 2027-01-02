// node pipeline/still.mjs <props.json> <outDir> t1,t2,... [scale] - renders frames at given seconds (for look-dev and QC)
import { bundle } from '@remotion/bundler'; import { selectComposition, renderStill, openBrowser } from '@remotion/renderer'; import fs from 'node:fs'; import path from 'node:path';
import { browserOpts } from './browser.mjs';
const [, , propsFile, out, times, scale = '0.5'] = process.argv; const inputProps = JSON.parse(fs.readFileSync(propsFile)); fs.mkdirSync(out, { recursive: true });
const serveUrl = process.env.BUNDLE ?? await bundle({ entryPoint: path.resolve('src/index.jsx'), publicDir: path.resolve('public') });
const browser = await openBrowser('chrome', browserOpts); const composition = await selectComposition({ serveUrl, id: 'short', inputProps, puppeteerInstance: browser, timeoutInMilliseconds: 240000, ...browserOpts });
const T = times.split(',').map(Number); let i = 0;
const work = async () => { while (i < T.length) { const k = i++, a = Date.now(); const frame = Math.min(composition.durationInFrames - 1, Math.round(T[k] * composition.fps)); try { await renderStill({ composition, serveUrl, frame, inputProps, puppeteerInstance: browser, scale: +scale, imageFormat: 'jpeg', jpegQuality: 92, output: path.join(out, `${T[k].toFixed(2).padStart(5, '0')}.jpg`), timeoutInMilliseconds: 240000, onBrowserLog: (l) => l.type !== 'info' && l.type !== 'log' && console.log(l.type, l.text.slice(0, 1500)), ...browserOpts }); console.log(T[k], Date.now() - a, 'ms'); } catch (e) { console.log(T[k], 'FAIL', String(e).slice(0, 1500)); } } };
await Promise.all([work(), work()]); await browser.close({ silent: true }); process.exit(0);
