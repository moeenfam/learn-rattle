// Has a translated file checked by AnTT, and says in plain words what came of it.
import { runAntt } from './wasi.js';

const LESSON = 'course/Lib.antt';
const PROJECT = '{"name": "course", "src": ".", "mounts": {"std": "../lib", "native": "../lib/native"}, "native-extensions": ["nat"]}';
export const ENV = { PWD: '/course', HOME: '/home', ANTT_CACHE_DIR: '/cache', ANTT_SPACE: '256' }; // in MiB: enough for the lessons, and small enough for phones to have a chance

/** What the page's worker does: gives AnTT's report on `text`, or says that AnTT stopped. */
export function report(module, files, text) {
  const encoder = new TextEncoder();
  const all = new Map([...files, ['course/antt-project.json', encoder.encode(PROJECT)], [LESSON, encoder.encode(text)]]);
  try {
    const { code, out, err } = runAntt(module, all, ['report', `/${LESSON}`], ENV);
    return { code, report: out.startsWith('{') ? JSON.parse(out) : null, err };
  } catch (e) {
    // A trap inside AnTT, such as a stack that is too deep. It never counts as a proof.
    return { code: null, report: null, err: String(e) };
  }
}

/** AnTT says this when it took a product such as `a * b` for a number of its own, so its values may break nothing. */
export const UNSURE = /may be no real counterexample/;

/** The numbers that break a claim, as AnTT gives them: { a: '200', b: '56' }. */
export function counterexample(message) {
  if (UNSURE.test(message)) return null;
  const [, tail] = message.match(/goal fails,[\s\S]*?\bat (`[\s\S]*)/) ?? [];
  if (!tail) return null;
  const found = {};
  for (const [, name, value] of tail.matchAll(/`([^`]+)` = `?(\d+)`?/g)) if (/^[a-z_][a-z0-9_]*$/.test(name) || /^length [a-z_]\w*\.now$/.test(name) || /^\w+-result-\d+$/.test(name)) found[name] ??= value;
  return Object.keys(found).length ? found : null;
}

/** Joins AnTT's report with what the translator says each declaration stands for: a list of { part, ok, example, message }. */
export function verdicts({ report: r, err }, { parts }) {
  if (!r) throw new Error(/stack|memory|RangeError/i.test(err) ? 'The proof checker ran out of room. Try a simpler version.' : `The proof checker stopped. ${err.slice(0, 300)}`);
  const byName = new Map(r.declarations.map((d) => [d.name, d]));
  return [...parts].map(([name, part]) => {
    const d = byName.get(name);
    // Only a proof that the kernel has checked counts. A declaration that is missing from the report does not.
    const ok = d?.status === 'admitted' && d.kernel_checked === true && d.assumed === false && !d.errors.length && !d.goals.length;
    const messages = (d?.errors ?? r.module_errors ?? []).map((e) => e.message ?? '');
    const waits = !ok && d?.errors.length > 0 && d.errors.every((e) => e.kind === 'DependsOnUnadmitted');
    return { part, ok, waits, hole: Boolean(d?.goals.length), message: messages.join('\n'), example: ok ? null : counterexample(messages.join('\n')) };
  });
}
