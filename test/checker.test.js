// Checks every puzzle, and the translator, with the same proof checker that the page uses.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { readCourseFiles } from '../scripts/course.js';
import { HOST, imageUrl, isCounted } from '../src/counter.js';
import { prepare, requirements, results } from '../src/grade.js';
import { parseCourse } from '../src/parse.js';
import { report } from '../src/proofs.js';
import { lessonView, quizView } from '../src/views.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { files, sources, puzzles } = readCourseFiles(root);
const course = parseCourse(files, sources, puzzles);
const unpack = (name) => gunzipSync(readFileSync(path.join(root, 'checker', name)));
const antt = await WebAssembly.compile(unpack('antt.wasm.gz'));
const library = JSON.parse(unpack('library.json.gz'));
const shipped = new Map([...Object.entries(library.text).map(([k, v]) => [k, Buffer.from(v)]), ...Object.entries(library.binary).map(([k, v]) => [k, Buffer.from(v, 'base64')])]);

function check(code, { language = 'rattle', checks = [], require = [], starter = '' } = {}) {
  const prepared = prepare({ code, language, checks });
  const answer = results(report(antt, shipped, prepared.text), prepared);
  const rules = requirements({ require, language, starter }, code);
  return { passed: answer.passed && rules.every((r) => r.ok), lines: [...answer.lines, ...rules] };
}
const bad = (result) => result.lines.filter((l) => !l.ok);
const fn = (head, body) => `fn f(${head} {\n${body}\n}\n`;

for (const lesson of course.lessons) {
  test(`${lesson.id}: the solution passes, and the starter doesn't`, () => {
    const solved = check(lesson.solution, lesson);
    assert.deepEqual(bad(solved), []);
    assert.equal(solved.passed, true);
    const started = check(lesson.starter, lesson);
    assert.equal(started.passed, false);
    for (const l of bad(started)) assert.ok(l.example || l.note || l.rule, `"${l.label}" says nothing useful: ${l.detail}`);
  });
}

// Each change of a solution, and whether it still does what the task asks for.
const swap = (id, from, to) => { const { solution } = course.byId.get(id); assert.ok(solution.includes(from), `${id}: ${from}`); return solution.replace(from, to); };
const MIDDLE = 'let gap = high - low;\n    prove! { gap / 2 < gap };\n    low + gap / 2';
test('wrong answers that are safe code still fail', () => {
  for (const [id, from, to] of [
    ['promises/no-runtime-checks', 'a + b < 256', 'a ≤ 200 × b ≤ 55'], ['promises/no-runtime-checks', 'a + b < 256', 'a < 0'], ['promises/not-too-strict', 'price ≤ balance', 'price < balance'],
    ['promises/dividing', '0 < days', 'days ≡ 7'], ['promises/dividing', 'total, 7', 'total, 1'], ['results/ensures', 'n < 128', 'n ≡ 127'], ['results/ensures', 'result ≡ n + n', 'n ≤ result'],
    ['results/a-weak-promise', ' × (result ≡ x ⊎ result ≡ y)', ''], ['results/find-the-bug', 'volume > high', 'volume < high'], ['callers/test-first', 'cost <= level', 'cost < level'],
    ['callers/test-first', 'cost <= level', 'cost <= level && level < 0'], ['callers/only-the-contract', 'n / 2 }', 'n }'], ['callers/the-middle', MIDDLE, 'prove! { low < high };\n    low'],
    ['callers/the-middle', MIDDLE, 'prove! { low < high };\n    low / 2 + high / 2'], ['callers/slices', '- 1]', '/ 2]'], ['callers/slices', '- 1]', '- readings.len()]'], ['callers/slices', '0 < length', '5 < length'],
    ['proofs/a-false-claim', '0 < n', '5 < n'], ['proofs/a-false-claim', '0 < n → n - 1 < n', '0 < n → n < n + 1'],
  ]) assert.equal(check(swap(id, from, to), course.byId.get(id)).passed, false, `${id}: ${to}`);
});
test('an extra promise doesn\'t get around the task', () => {
  const from = (id, ...changes) => { const lesson = course.byId.get(id); let code = lesson.starter; for (const [a, b] of changes) { assert.ok(code.includes(a), `${id}: ${a}`); code = code.replace(a, b); } return check(code, lesson); };
  const KEEP = '(cost ≤ level → result ≡ level - cost) × (level < cost → result ≡ level) }';
  for (const [name, r] of Object.entries({
    after: from('callers/test-first', [KEEP, `${KEEP}\n    requires { cost ≤ level }`]),
    before: from('callers/test-first', [`ensures { ${KEEP}`, `requires { cost ≤ level }\n    ensures { ${KEEP}`]),
    clamp: from('results/find-the-bug', ['requires { low ≤ high }', 'requires { low ≤ high }\n    requires { volume ≡ high }']),
    halfway: from('callers/the-middle', ['requires { low < high }', 'requires { low < high }\n    requires { high < 1000 }'], ['let sum', 'prove! { low < high };\n    let sum']),
    smaller: from('callers/the-middle', ['low: u32, high: u32) -> u32', 'low: u16, high: u16) -> u16'], ['let sum', 'prove! { low < high };\n    let sum']),
    decoy: check(`${course.byId.get('results/find-the-bug').starter.replace('low ≤ high }', 'volume ≡ high × low ≤ high }')}\nfn other(low: u8, high: u8) -> u8 requires { low ≤ high } { low }`, course.byId.get('results/find-the-bug')),
comment: check(course.byId.get('callers/test-first').solution.replace('{\n        use_charge(level, cost)', '{\n        /* use_charge( */ level - cost'), course.byId.get('callers/test-first')),
    impossible: check(swap('promises/dividing', 'fn weekly_average(total: u32) -> u32', 'fn weekly_average(total: u32) -> u32 requires { total < 0 }'), course.byId.get('promises/dividing')),
    halved: check(swap('promises/dividing', 'average(total, 7)', 'average(total, 7) / 2'), course.byId.get('promises/dividing')),
    wider: check(course.byId.get('promises/no-runtime-checks').solution.replaceAll('u8', 'u16').replace('256', '65536'), course.byId.get('promises/no-runtime-checks')),
  })) { assert.equal(r.passed, false, name); assert.ok(bad(r).some((l) => l.rule), name); }
});
test('the slices puzzle takes only the last reading', () => {
  const lesson = course.byId.get('callers/slices');
  const answer = (body) => check(swap(lesson.id, 'readings[readings.len() - 1]', body), lesson);
  for (const body of ['let last = readings.len() - 1;\nlet first: usize = 0;\nreadings[first]', 'let last = readings.len() - 1;\nif last < 1 { readings[last] } else { readings[last - 1] }', 'let last = readings.len() - 1;\nreadings[last] / 2',
    'if readings.len() > 5 { 0 } else { readings[readings.len() - 1] }', 'if readings.len() > 5 { return 0; }\nreadings[readings.len() - 1]', 'let x = readings[readings.len() - 1];\nx - x', '0']) {
    const r = answer(body);
    assert.equal(r.passed, false, body);
    assert.ok(bad(r).some((l) => l.label === 'Gives the last reading'), body);
  }
  for (const body of ['let x = readings[readings.len() - 1];\nx', 'let x: u16 = readings[readings.len() - 1usize];\nreturn x;', 'if readings.len() == 1 { readings[0] } else { readings[readings.len() - 1] }', 'let n = readings.len();\nlet last = n - 1;\nreadings[last]']) assert.deepEqual(bad(answer(body)), [], body);
});
test('other right answers pass', () => {
  for (const [id, from, to] of [
    ['promises/no-runtime-checks', 'a + b < 256', 'b + a ≤ 255'], ['promises/not-too-strict', 'price ≤ balance', 'balance ≥ price'], ['promises/dividing', '0 < days', 'days ≢ 0'], ['results/ensures', 'n + n }', '2 * n }'],
    ['results/a-weak-promise', 'x ≤ result × y ≤ result × (result ≡ x ⊎ result ≡ y)', 'result ≡ max x y'], ['callers/test-first', 'if cost <= level {', 'if level < cost { return level; }\n    if cost <= level {'],
    ['callers/only-the-contract', 'result ≡ n / 2', 'result ≤ 127'], ['callers/the-middle', MIDDLE, 'let halfway = low + (high - low) / 2;\n    prove! { halfway < high };\n    halfway'],
    ['callers/slices', 'readings[readings.len() - 1]', 'let last = readings.len() - 1;\n    readings[last]'], ['callers/slices', '0 < length readings.now', 'length readings.now ≢ 0'],
    ['callers/slices', 'readings[readings.len() - 1]', 'let n = readings.len();\n    readings[n - 1]'], ['callers/slices', 'readings.len() - 1', '(readings.len() - 1)'], ['promises/dividing', 'average(total, 7)', 'average(total, 7u32)'], ['promises/dividing', 'average(total, 7)', 'let days: u32 = 7;\n    average(total, days)'],
    ['callers/only-the-contract', 'right: u8)', 'right: u8,)'], ['proofs/facts-are-types', ' : ', '  : '], ['callers/the-middle', 'gap = high', 'gap=high'], ['results/find-the-bug', 'requires {', '/* as before */ requires {'],
    ['proofs/a-false-claim', '0 < n', 'n ≢ 0'], ['proofs/a-false-claim', '0 < n', '1 ≤ n'], ['proofs/facts-are-types', 'omega', 'grind'],
  ]) { const r = check(swap(id, from, to), course.byId.get(id)); assert.deepEqual(bad(r), [], `${id}: ${to}`); assert.equal(r.passed, true, `${id}: ${to}`); }
});
test('a fact can never bring in what it doesn\'t prove', () => {
  for (const fact of ['(z : ℕ) → a < 1 → a < 2', '(z : ℕ) → a ≡ a', '(a : ℕ) → a < a + 1', '(usize-limit : ℕ) → usize-limit ≡ usize-limit', '(result : ℕ) → a < 300', 'a < 256 × a ≤ 255', '¬ (a < 0)', '(known-1 : ℕ) → a < 256']) {
    let r;
    try { r = check(fn('a: u8) -> u8', `prove! { ${fact} };\na + 255`)); } catch (e) { if (!e.line) throw e; continue; }
    assert.equal(r.passed, false, fact);
    assert.ok(bad(r).length, fact);
  }
  const lesson = course.byId.get('promises/no-runtime-checks');
  assert.equal(check('fn add(a: u8, b: u8) -> u8 requires { a + b < 256 ⊎ a ≡ 255 } { prove! { (z : ℕ) → a + b < 256 → a < 256 }; a + b }', lesson).passed, false);
  const slices = course.byId.get('callers/slices');
  assert.equal(check('fn newest(readings: &[u16]) -> u16 requires { 0 < length readings.now } { prove! { (k : ℕ) → length readings.now < length readings.now → 0 < length readings.now }; readings[readings.len()] }', slices).passed, false);
  // Such a fact is still fine to state, also in a function with an \`ensures\`.
  const fine = check(fn('a: u8) -> u8 ensures { result ≡ a }', 'prove! { (z : ℕ) → a < 1 → a < 2 };\na'));
  assert.deepEqual(bad(fine), []);
});
test('no numbers are shown for a product that may be fine', () => {
  assert.equal(check('fn f(a: u8, b: u8) -> u8 requires { a < 10 × b < 10 } { a * b }').passed, true);
  const r = bad(check('fn f(a: u8, b: u8, c: u8) -> u8 requires { a * b * c < 200 × 0 < c × 0 < b } { a * b }'));
  for (const l of r) if (l.example) assert.ok(l.example.a * l.example.b > 255, JSON.stringify(l.example));
});
test('a broken helper in an AnTT puzzle is named', () => {
  const r = check(`Big : (n : ℕ) → n < n\nBig n = omega\n${course.byId.get('proofs/facts-are-types').solution}`, course.byId.get('proofs/facts-are-types'));
  assert.equal(r.passed, false);
  assert.match(bad(r)[0].label, /`Big` isn't proved/);
  assert.equal(bad(r)[0].line, 1);
});
test('what can go wrong is never proved', () => {
  for (const [head, body] of [
    ['a: u8, b: u8) -> u8', 'a + b'], ['a: u8, b: u8) -> u8', 'a - b'], ['a: u8, b: u8) -> u8', 'a * b'], ['a: u8, b: u8) -> u8', 'a / b'], ['a: u8, b: u8) -> u8', 'a % b'],
    ['a: u8) -> u8', 'a / 0'], ['a: u64) -> u64', 'a + 1'], ['a: usize) -> usize', 'a + 1'], ['s: &[u8], i: usize) -> u8', 's[i]'], ['s: &[u8]) -> u8', 's[0]'],
    ['s: &[u8]) -> u8', 's[0] + 1'], ['a: u8) -> u8', 'if a < 255 { a + 1 } else { a + 1 }'], ['a: u8) -> u8', 'if a < 9 || a > 7 { a + 1 } else { 0 }'],
    ['a: u8, b: u8) -> u8', 'if a < 9 && b < 9 { 0 } else { a + 1 }'], ['a: u8) -> u8', 'if !(a < 255) { a + 1 } else { 0 }'], ['a: u8) -> u8', 'if a == 255 { return 0; }\na + 2'],
    ['a: u8) -> u8 ensures { result < a }', 'a'], ['a: u8) -> u8 ensures { result ≡ a }', 'if a < 5 { return 0; }\na'], ['a: u8) -> u8', 'prove! { a < 200 };\na'],
    ['a: u8) -> u8', 'let b = a / 2; let c = b + 129; c'], ['a: u8, b: u8) -> u8', 'a - b - b'],
  ]) assert.equal(check(fn(head, body)).passed, false, `${head} { ${body} }`);
});
test('what is always fine is proved', () => {
  for (const [head, body] of [
    ['a: u8, b: u8) -> u8', 'a / 2 + b / 2'], ['a: u8) -> u8', 'if a < 255 { a + 1 } else { a }'], ['a: u8) -> u8', 'if a >= 255 { return 0; }\na + 1'],
    ['a: u8, b: u8) -> u8', 'if a < 9 && b < 9 { a + b } else { 0 }'], ['a: u8, b: u8) -> u8', 'if a > 9 || b > 9 { 0 } else { a + b }'], ['a: u8) -> u8', 'if a != 255 { a + 1 } else { 0 }'],
    ['s: &[u8], i: usize) -> u8', 'if i < s.len() { s[i] } else { 0 }'], ['a: u32, b: u32) -> u32', '(a / 2) + (b / 2)'], ['a: u8) -> u8 ensures { result < 10 }', 'a % 10'],
    ['a: u8, b: u8) -> u8', 'let big = if a < b { b } else { a };\nbig - a'], ['s: &[u8]) -> usize ensures { result ≡ length s.now }', 's.len()'], ['a: u8) -> u8 requires { a * a < 100 }', 'a * a'],
  ]) { const r = check(fn(head, body)); assert.deepEqual(bad(r), [], `${head} { ${body} }`); assert.equal(r.passed, true); }
});
test('each comparison and each type has exactly the right limits', () => {
  const passes = (head, body) => check(fn(head, body)).passed;
  // The first of each pair is only just fine, and the second only just isn't.
  for (const [fine, wrong] of [
    ['if a < 5 { a + 251 } else { 0 }', 'if a < 5 { a + 252 } else { 0 }'], ['if a < 5 { 0 } else { a - 5 }', 'if a < 5 { 0 } else { a - 6 }'],
    ['if a <= 5 { a + 250 } else { 0 }', 'if a <= 5 { a + 251 } else { 0 }'], ['if a <= 5 { 0 } else { a - 6 }', 'if a <= 5 { 0 } else { a - 7 }'],
    ['if a > 5 { a - 6 } else { 0 }', 'if a > 5 { a - 7 } else { 0 }'], ['if a > 5 { 0 } else { a + 250 }', 'if a > 5 { 0 } else { a + 251 }'],
    ['if a >= 5 { a - 5 } else { 0 }', 'if a >= 5 { a - 6 } else { 0 }'], ['if a >= 5 { 0 } else { a + 251 }', 'if a >= 5 { 0 } else { a + 252 }'],
    ['if a == 5 { a + 250 } else { 0 }', 'if a == 5 { a + 251 } else { 0 }'], ['if a == 255 { 0 } else { a + 1 }', 'if a == 5 { 0 } else { a + 1 }'],
    ['if a != 255 { a + 1 } else { 0 }', 'if a != 5 { a + 1 } else { 0 }'], ['if a != 5 { 0 } else { a + 250 }', 'if a != 5 { 0 } else { a + 251 }'],
  ]) { assert.equal(passes('a: u8) -> u8', fine), true, fine); assert.equal(passes('a: u8) -> u8', wrong), false, wrong); }
  for (const [type, largest] of Object.entries({ u8: '255', u16: '65535', u32: '4294967295', u64: '18446744073709551615', usize: '4294967295' })) {
    assert.equal(passes(`a: ${type}) -> ${type} requires { a < ${largest} }`, 'a + 1'), true, type);
    assert.equal(passes(`a: ${type}) -> ${type} requires { a ≤ ${largest} }`, 'a + 1'), false, type);
    if (type !== 'usize') assert.equal(passes(`a: ${type}) -> ${type} ensures { result ≤ ${largest} }`, 'a'), true, type);
    assert.equal(passes(`a: ${type}) -> ${type} ensures { result < ${largest} }`, 'a'), false, type);
  }
  // A slice may be long.
  assert.equal(passes('s: &[u8]) -> u8 requires { 4000000000 < length s.now }', 's[s.len()]'), false);
});
test('a caller relies on the contract, and proves what it asks for', () => {
  const next = 'fn next(n: u8) -> u8 requires { n < 255 } ensures { result ≡ n + 1 } { n + 1 }\n';
  assert.equal(check(`${next}fn f(a: u8) -> u8 { if a < 9 { next(next(a)) } else { 0 } }`).passed, true);
  assert.equal(check(`${next}fn f(a: u8) -> u8 { if a < 255 { next(next(a)) } else { 0 } }`).passed, false);
  const r = check('fn low(n: u8) -> u8 { 1 }\nfn f(a: u8) -> u8 { low(a) + 1 }');
  assert.equal(bad(r)[0].example['result of low'], '255');
});
test('names may stand right next to what follows', () => {
  for (const body of ['if level==0 { 1 } else { 2 }', 'if level!=0 { 1 } else { 2 }', 'let gap=level;\ngap', '/* one\n two */ level // three', 'if level<=9 { level } else { 9 }']) assert.equal(check(fn('level: u8) -> u8 ensures { result < 256 }', body)).passed, true, body);
});
test('only what the kernel has checked counts as proved', () => {
  const lesson = course.byId.get('promises/no-runtime-checks');
  const prepared = prepare({ code: lesson.solution, language: 'rattle', checks: lesson.checks });
  const answer = report(antt, shipped, prepared.text);
  const passes = (change) => { const copy = structuredClone(answer); change(copy.report); return results(copy, prepared).passed; };
  assert.equal(passes(() => {}), true);
  assert.equal(passes((r) => { for (const d of r.declarations) d.kernel_checked = false; }), false);
  assert.equal(passes((r) => { for (const d of r.declarations) d.assumed = true; }), false);
  assert.equal(passes((r) => { r.declarations = []; }), false);
  assert.equal(passes((r) => { r.verdict = 'rejected'; }), false);
  assert.equal(passes((r) => { r.trust.assumed = ['oops']; }), false);
  assert.equal(passes((r) => { r.trust.on_trust = ['oops']; }), false);
});
test('AnTT puzzles can\'t be passed with an assumption or a hole', () => {
  const lesson = course.byId.get('proofs/facts-are-types');
  for (const code of ['grows : (n : ℕ) → 0 < n → n < n + n\ngrows n positive = ?', 'grows : (n : ℕ) → n < n + 1\ngrows n = omega', 'grows : (n : ℕ) → 0 < n → n < n + n\ngrows = grows', 'grows : (n : ℕ) → 0 < n → n < n + n\n']) assert.equal(check(code, lesson).passed, false, code);
  for (const code of ['axiom grows : (n : ℕ) → 0 < n → n < n + n', '  axiom oops : (a b : ℕ) → a < b\ngrows : (n : ℕ) → 0 < n → n < n + n\ngrows n p = oops n _']) assert.throws(() => check(code, lesson), /only supports/);
});
test('a theorem without a space before its colon is explained', () => {
  const lesson = course.byId.get('proofs/facts-are-types');
  assert.throws(() => check(lesson.solution.replace(' : ', ': '), lesson), (e) => { assert.match(e.message, /Put a space before the `:`/); assert.match(lesson.solution.split('\n')[e.line - 1], / : /); return true; });
});
test('code that the page can\'t read is refused with a line number', () => {
  for (const [code, message, line] of [
    ['', /Write a function/, 1], ['fn f(a: u8) -> u8 {\n  a +\n}', /Expected a value/, 3], ['fn f(a: u8) -> u8 {\n  a;\n}', /thrown away/, 2], ['fn f(a: u8) -> u8 {\n  b\n}', /no variable called `b`/, 2],
    ['fn f(a: u8, b: u16) -> u8 {\n  a + b\n}', /different types/, 2], ['fn f(a: u8) -> u8 {\n  300\n}', /doesn't fit/, 2], ['fn f(a: u8) -> u8\n requires { a <= 3 }\n{ a }', /write `≤`/, 2],
    ['fn f(a: u8) -> u8 requires { a = 3 } { a }', /write `≡`/, 1], ['fn f(a: u8) -> u8 requires { (a < 3 } { a }', /brackets/, 1], ['fn f(a: u8) -> u8 requires { a < 3 { a }', /never closed/, 1],
    ['fn f(result: u8) -> u8 { 1 }', /another name/, 1], ['fn f(a: u8) -> u8 { f(a) }', /call themselves/, 1], ['fn f(a: u8) -> u8 { let mut b = a; b }', /let mut/, 1], ['fn f(a: String) -> u8 { 1 }', /not `String`/, 1],
    ['fn f(a: u8) -> u8 { while a < 3 { } a }', /doesn't support `while`/, 1], ['fn f(a: u8) -> u8 {\n  a / 2 + 1u64\n}', /different types/, 2], ['fn f(a: u8) -> u8 {\n  return a;\n  a + 255\n}', /Nothing after a `return`/, 3], ['fn f(a: u8) -> u8 requires { a+1 < 9 } { a }', /space on both sides of `\+`/, 1],
    ['fn f(elim: u8) -> u8 { 1 }', /another name/, 1], ['fn f(a: u8) -> u8 {\n  let b = 1u8;\n  let b = 2u8;\n  b\n}', /already used/, 3], ['fn f(a: u8) -> u8 {\n  let a = 1u8;\n  a\n}', /already used/, 2],
    ['fn f(a: u32) -> u32 {\n  let b = 7;\n  a / b\n}', /such as `let b: u32 = /, 2], ['fn f(s: &[u8]) -> u8 requires { s.now ≢ [] } { s[0] }', /`0 < length items\.now`/, 1], ['fn f(a: u8) -> u8 {\n  `a`\n}', /can't read a backtick/, 2], ['fn f(a: u8) -> u8 { a }\n/* hi', /never closed/, 2],
    ['fn g(a: u8) -> u8 { a }\n#[total]\nfn f(a: u8) -> u8 {\n  g(a)\n}', /can only call functions that are `#\[total\]`/, 4], ['fn f(a: u8) -> u8 { a ≤ 3 }', /can't read `≤`/, 1], ['fn f(a: u8) -> u8 { a', /never closed/, 1], ['fn f(a: u8) -> u8 { if a < 3 { 1 } }', /needs an `else`/, 1],
  ]) assert.throws(() => check(code), (e) => { assert.match(e.message, message); assert.equal(e.line, line, code); return true; });
  const wrong = check('fn f(a: u8) -> u8 requires { b < 3 } { a }');
  assert.equal(wrong.passed, false);
  assert.match(bad(wrong)[0].label, /can't be read/);
  assert.match(bad(wrong)[0].detail, /`b` is not in scope/);
});
test('the lessons leave no stray Markdown on the page', () => {
  const store = { draft: () => null, isDone: () => false, isEmpty: true };
  for (const lesson of course.lessons) assert.doesNotMatch(lessonView({ course, store, lesson }).body, /\*\*/, lesson.id);
  for (const { title } of [...course.lessons, ...course.chapters]) assert.doesNotMatch(title, /[`*]/, title);
  for (const chapter of course.chapters) assert.doesNotMatch(quizView({ course, store, chapter }).body, /\*\*/, chapter.slug);
});
test('visits and events are counted only on the published page', () => {
  assert.equal(isCounted('localhost', 'x'), false);
  assert.equal(isCounted(HOST, 'x'), true);
  assert.equal(isCounted(HOST, ''), false);
  assert.equal(imageUrl(undefined, 1, 'x'), 'https://x.goatcounter.com/count?p=%2Flearn-rattle&rnd=1');
  assert.equal(imageUrl('chapter-finished/results', 2, 'x'), 'https://x.goatcounter.com/count?p=chapter-finished%2Fresults&e=true&rnd=2');
});
test('the shipped checker has no paths of the computer that built it', () => {
  for (const [name, bytes] of [['antt.wasm', unpack('antt.wasm.gz')], ...shipped]) assert.doesNotMatch(bytes.toString('latin1'), /\/Users\/|\/home\/[a-z]|\/private\/|scratchpad/, name);
});
test('the built page is up to date', async () => {
  const { buildPage } = await import('../build.js');
  assert.equal(readFileSync(path.join(root, 'index.html'), 'utf8'), buildPage());
});
