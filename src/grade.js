// Puts a puzzle together for the checker, and turns what comes back into the lines that the page shows.
import { CodeError, parse, withoutComments } from './rattle.js';
import { PRELUDE, translate } from './goals.js';
import { UNSURE, verdicts } from './proofs.js';

/** Reads checks.txt: `label => claim`, and for AnTT puzzles `label => claim => proof`. A claim may also be `last returns items[...]`. */
export const parseChecks = (text = '') => text.split('\n').filter((l) => l.trim()).map((line) => {
  const [label, claim, proof] = line.split(' => ');
  return { label, claim, proof };
});

/** What a rule such as `clamp.contract` compares: these parts of the function must be the same as in the starter. */
const PARTS = {
  signature: (f) => f.signature,
  requires: (f) => f.requires.map((t) => t.text.replace(/\s/g, '')).join('\n'),
  ensures: (f) => f.ensures.map((t) => t.text.replace(/\s/g, '')).join('\n'),
  body: (f) => f.words,
  contract: (f) => [f.signature, PARTS.requires(f), PARTS.ensures(f)].join('\n\n'),
};
/**
 * Checks the lines under "### Require", each `rule => label`. A rule is one of:
 * - `clamp.contract`, or `.signature`, `.requires`, `.ensures`, `.body`: that part of the function is as it was in the
 *   starter. Several can be joined, as in `clamp.signature+body`
 * - `clamp: pattern`: the pattern is in that function
 * - `pattern`: it is anywhere in the code. A `!` in front means that it must be absent
 */
export const requirements = ({ require, language, starter }, code) => {
  const functions = language === 'antt' ? [] : parse(code);
  const find = (list, name) => list.find((f) => f.name === name);
  const holds = (rule) => {
    const [, same, parts] = rule.match(/^(\w+)\.((?:signature|contract|requires|ensures|body|\+)+)$/) ?? [];
    if (same) return find(functions, same) !== undefined && parts.split('+').every((part) => PARTS[part](find(functions, same)) === PARTS[part](find(parse(starter), same)));
    const [, name, inside] = rule.match(/^(\w+): (.+)$/) ?? [];
    if (name) return new RegExp(inside).test(find(functions, name)?.source ?? '');
    const plain = language === 'antt' ? code.replace(/--[^\n]*/g, '') : withoutComments(code);
    return rule.startsWith('!') ? !new RegExp(rule.slice(1)).test(plain) : new RegExp(rule).test(plain);
  };
  return require.map(({ pattern, message }) => ({ ok: holds(pattern), label: message, rule: true }));
};

/** The file that AnTT gets. Throws a CodeError if the page can't read the code. */
export function prepare({ code, language, checks }) {
  if (language === 'antt') {
    if (/^\s*(from|axiom|postulate|ruleset|option|pragma)\b/m.test(code)) throw new CodeError('This page only supports theorems and their proofs here.', 1);
    const lines = code.split('\n');
    const tight = lines.findIndex((l) => /^[a-z][\w-]*:/.test(l));
    if (tight >= 0) throw new CodeError('Put a space before the `:`, as in `name : claim`.', tight + 1);
    const names = [...code.matchAll(/^([a-z][\w-]*) +:/gmu)].map((m) => m[1]);
    if (!names.length) throw new CodeError('Write a theorem first, as `name : claim`.', 1);
    const parts = new Map();
    for (const name of names) parts.set(name, { fn: name, label: `The proof of \`${name}\``, line: lines.findIndex((l) => l.startsWith(`${name} `) && /^\S+ +:/.test(l)) + 1, own: true });
    const text = `${PRELUDE}\n${code.trimEnd()}\n`;
    const extra = checks.map((c, k) => { parts.set(`lesson-check-${k + 1}`, { ...c, extra: true }); return `\nlesson-check-${k + 1} : ${c.claim}\nlesson-check-${k + 1} = ${c.proof}\n`; }).join('');
    return { text: text + extra, parts, first: PRELUDE.split('\n').length };
  }
  // A check names a contract as `add.requires`. Slices and numbers are checked for the smallest `usize`.
  const RETURNS = /^(\w+) returns (\w+)\[(.+)\]$/;
  const wanted = checks.filter((c) => RETURNS.test(c.claim)).map(({ label, claim }) => {
    const [, name, slice, index] = claim.match(RETURNS);
    return { name, label, at: (own) => index.replaceAll(`${slice}.now`, `${own}.now`) };
  });
  checks = checks.filter((c) => !RETURNS.test(c.claim));
  const claims = checks.map((c) => ({ ...c, claim: c.claim.replace(/\b(\w+)\.(requires|ensures)\b/g, '$1-$2 4294967296') }));
  const functions = parse(code);
  for (const { name } of wanted) if (!functions.some((f) => f.name === name)) throw new CodeError(`The function \`${name}\` is missing.`, 1);
  const missing = [];
  const ready = claims.filter((c, k) => {
    const [, name, kind] = checks[k].claim.match(/\b(\w+)\.(requires|ensures)\b/) ?? [];
    if (!name) return true;
    const f = functions.find((g) => g.name === name);
    if (!f) throw new CodeError(`The function \`${name}\` is missing.`, 1);
    if (!f[kind].length) missing.push({ ok: false, label: c.label, note: `\`${name}\` has no \`${kind}\` yet.` });
    return f[kind].length > 0;
  });
  return { ...translate(code, ready, wanted), missing };
}

/** One line of the result: { ok, label, line, example, note }. */
function lineOf(v) {
  const { part, ok } = v;
  if (part.contract) return ok ? null : { ok, label: `The \`${part.contract}\` of \`${part.fn}\` can't be read`, line: part.line, detail: v.message, unread: true };
  const label = part.extra ? part.label : part.own ? part.label : `\`${part.fn}\`: ${part.label}`;
  // Without numbers to show, say in words what is wrong. AnTT's own message helps only with proofs that the learner wrote.
  const words = ok || v.example ? null : v.waits ? 'This waits for the problem above.' : v.hole ? 'There is still a `?` here.' : UNSURE.test(v.message) ? "No proof was found. This checker can't always handle two variables multiplied together." : /goal fails/.test(v.message) ? "This isn't true." : null;
  const example = v.example && Object.fromEntries(Object.entries(v.example).map(([name, value]) => [name.replace(/^(.+)-result-\d+$/, 'result of $1'), value]));
  return { ok, label, line: part.line ?? null, example, note: words, detail: ok || v.example || words ? null : v.message || 'No proof was found.' };
}

/** { passed, lines }: what the page shows after a check. */
export function results(answer, prepared) {
  const { report } = answer;
  if (report?.stopped) return { passed: false, lines: [{ ok: false, label: "The checker can't read this", line: prepared.first ? report.stopped.span.start[0] - prepared.first : null, detail: report.stopped.message }] };
  let lines = verdicts(answer, prepared).map(lineOf).filter(Boolean);
  if (lines.some((l) => l.unread)) lines = lines.filter((l) => l.unread);
  // Whatever else AnTT refused, such as a helper in an unusual style, or the learner would see no reason for the result.
  for (const d of report.declarations) {
    if (prepared.parts.has(d.name) || d.status === 'admitted') continue;
    lines.push({ ok: false, label: `\`${d.name}\` isn't proved`, line: prepared.first ? d.span.start[0] - prepared.first : null, detail: d.errors.map((e) => e.message).join('\n') || null });
  }
  // The same goal may stand on several paths. Show it once, and show it as failed if any of them fails.
  const seen = new Map();
  for (const l of lines) {
    const key = `${l.line}:${l.label}`;
    if (!seen.has(key) || (seen.get(key).ok && !l.ok)) seen.set(key, l);
  }
  const clean = report.verdict === 'accepted' && report.trust.assumed.length === 0 && report.trust.on_trust.length === 0;
  const all = [...seen.values(), ...(prepared.missing ?? [])];
  return { passed: clean && all.length > 0 && all.every((l) => l.ok), lines: all };
}

const wrong = (example) => `It goes wrong with ${Object.entries(example).map(([name, value]) => `\`${name} = ${value}\``).join(' ')}`;
/** The lines of a result, as the page shows them: what needs attention comes first. */
export const shown = ({ passed, lines }) => ({
  passed,
  checks: [...lines].sort((a, b) => a.ok - b.ok).map(({ ok, label, line, detail, example, note, rule }) => ({
    ok, label, line, detail, note: example ? wrong(example) : note, flag: ok ? (rule ? 'Yes' : 'Proved') : null,
  })),
});
