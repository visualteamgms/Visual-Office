import fs from 'node:fs';
// Uses CHROME_PATH, else a preinstalled headless shell, else Remotion's own download.
const find = () => { if (process.env.CHROME_PATH) return process.env.CHROME_PATH; const b = '/opt/pw-browsers'; if (!fs.existsSync(b)) return null; const d = fs.readdirSync(b).find((x) => x.startsWith('chromium_headless_shell-')); return d ? `${b}/${d}/chrome-headless-shell-linux64/chrome-headless-shell` : null; };
const exe = find();
export const browserOpts = { ...(exe ? { browserExecutable: exe } : {}), chromiumOptions: { gl: process.env.GL ?? 'swangle' }, logLevel: 'warn' };
