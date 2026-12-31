// Packs a new build of the proof checker for the page: node scripts/pack-checker.js <antt.wasm> <antt's lib folder>
// checker/build.sh makes that build and then runs this. AnTT checks its library here once, so the page doesn't have to.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PRELUDE } from '../src/goals.js';
import { ENV } from '../src/proofs.js';
import { runAntt } from '../src/wasi.js';

const [wasm, lib] = process.argv.slice(2);
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public/checker');
const all = ['src', 'native/src'].flatMap((dir) => readdirSync(path.join(lib, dir), { recursive: true }).filter((f) => f.endsWith('.antt')).map((f) => `${dir}/${f}`));

const code = readFileSync(wasm);
const files = new Map(['antt-project.json', 'native/antt-project.json', ...all].map((f) => [`lib/${f}`, readFileSync(path.join(lib, f))]));
files.set('cache/.keep', new Uint8Array());
files.set('home/.keep', new Uint8Array());
files.set('course/antt-project.json', Buffer.from('{"name": "course", "src": ".", "mounts": {"std": "../lib", "native": "../lib/native"}, "native-extensions": ["nat"]}'));
files.set('course/Lib.antt', Buffer.from(PRELUDE));
const { code: status, err, files: after, used } = runAntt(await WebAssembly.compile(code), files, ['check', '/course/Lib.antt'], ENV);
if (status !== 0) throw new Error(`AnTT refused its library:\n${err}`);

const library = { text: Object.fromEntries([...files].filter(([name]) => name.startsWith('lib/') && used.has(name)).map(([name, data]) => [name, data.toString('utf8')])), binary: {} };
for (const [name, data] of after) if (!files.has(name) && !name.includes('course')) library.binary[name] = Buffer.from(data).toString('base64');
for (const [name, data] of [['antt.wasm.gz', code], ['library.json.gz', JSON.stringify(library)]]) {
  const packed = gzipSync(data, { level: 9 });
  writeFileSync(path.join(out, name), packed);
  console.log(`${name}: ${(packed.length / 1e6).toFixed(1)} MB`);
}
console.log('Checked before it was packed:', Object.keys(library.binary).join('\n  ') || 'nothing');
console.log('Library files:', Object.keys(library.text).length);
