// Gets the proof checker once, and gives each check a fresh one in its own worker.
import { prepare, requirements, results } from './grade.js';

const PATIENCE = 60_000;
let loading = null;
let progress = 0;

async function get(url, counted) {
  let response;
  try { response = await fetch(url); } catch { throw new Error(location.protocol === 'file:' ? 'The proof checker can\'t be loaded from a file on your disk. Open this page from a web server, for example with `npm start`.' : 'The proof checker could not be loaded. Check your connection, then press Check again.'); }
  if (!response.ok) throw new Error(`The proof checker could not be loaded (${response.status}). Try again in a minute.`);
  const total = Number(response.headers.get('Content-Length'));
  const chunks = [];
  let size = 0;
  for (const reader = response.body.getReader(); ;) {
    const { done, value } = await reader.read().catch(() => { throw new Error('The download of the proof checker stopped halfway. Check your connection, then press Check again.'); });
    if (done) break;
    chunks.push(value);
    size += value.length;
    if (counted && total) progress = Math.min(99, Math.round((size / total) * 100));
  }
  // Some servers unpack the file on the way.
  const packed = chunks[0]?.[0] === 0x1f && chunks[0]?.[1] === 0x8b;
  const blob = new Blob(chunks);
  return packed ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(blob);
}

export function loadChecker() {
  loading ??= (async () => {
    const [library, code] = await Promise.all([get('checker/library.json.gz', false), get('checker/antt.wasm.gz', true)]);
    progress = 100;
    try { return { library: await library.json(), module: await WebAssembly.compile(await code.arrayBuffer()) }; } catch { throw new Error('The proof checker arrived damaged. Press Check to get it again.'); }
  })().catch((e) => { loading = null; progress = 0; throw e; });
  return loading;
}

async function run({ module, library }, text) {
  // Vite puts the worker's code into the page. Only a browser gets here, so the tests can still load this file in Node.
  const { default: Proof } = await import('./worker.js?worker&inline');
  const worker = new Proof();
  let timer;
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('This took too long to check. Try a simpler version.')), PATIENCE);
    worker.onmessage = ({ data }) => resolve(data);
    worker.onerror = (e) => { e.preventDefault(); reject(new Error(`The proof checker could not start. ${e.message ?? ''}`)); };
    worker.postMessage({ module, library, text });
  }).finally(() => { clearTimeout(timer); worker.terminate(); });
}

export async function checkLesson(lesson, code, tell) {
  let prepared;
  let rules;
  try {
    prepared = prepare({ code, language: lesson.language, checks: lesson.checks });
    rules = requirements(lesson, code);
  } catch (e) {
    if (!('line' in e)) throw e;
    return { passed: false, lines: [{ ok: false, label: e.message, line: e.line }] };
  }
  const say = () => tell(progress < 100 ? `Getting the proof checker, only the first time: ${progress}%` : 'Proving…');
  say();
  const timer = setInterval(say, 200);
  try {
    const answer = results(await run(await loadChecker(), prepared.text), prepared);
    return { passed: answer.passed && rules.every((r) => r.ok), lines: [...answer.lines, ...rules] };
  } finally { clearInterval(timer); }
}
