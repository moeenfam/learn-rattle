// Checks everything that needs no proof checker and no browser: the lessons' format, the screens, and saved progress.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readCourseFiles } from '../scripts/course.js';
import { COUNTER } from '../src/counter.js';
import { markdown } from '../src/markdown.js';
import { parseCourse } from '../src/parse.js';
import { gradeQuiz } from '../src/quiz.js';
import { EMPTY, makeStore } from '../src/state.js';
import { packProgress, readProgress } from '../src/transfer.js';
import { errorView, homeView, lessonView, quizView } from '../src/views.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { files, sources, puzzles } = readCourseFiles(root);
const course = parseCourse(files, sources, puzzles);
const steps = JSON.parse(readFileSync(path.join(root, 'test/fixtures/steps.json'), 'utf8'));
const NOW = new Date('2026-12-27T10:00:00.000Z');
const DAY = '2026-12-26T03:04:05.000Z';
const read = (file) => readProgress(typeof file === 'string' ? file : JSON.stringify({ app: 'rattle-course', version: 1, ...file }), course, NOW);
const storeWith = (state, save = () => {}) => makeStore({ ...structuredClone(EMPTY), ...state }, save);

test('every lesson and chapter is complete', () => {
  assert.deepEqual(Object.keys(puzzles).sort(), course.lessons.map((l) => l.id).sort(), 'each puzzle folder belongs to a lesson');
  for (const l of course.lessons) assert.ok(l.prose && l.task && l.hint && l.language && l.starter !== l.solution && l.require.every((r) => r.label), l.id);
  for (const c of course.chapters) {
    assert.ok(c.summary && c.recap && c.sources.length && c.quiz.length, c.slug);
    for (const q of c.quiz) assert.ok(q.text && q.why && q.options.length > 1 && q.answer >= 0, q.text);
  }
});
test('an incomplete lesson or quiz stops the build', () => {
  const build = (text, code = { starter: 'a', solution: 'b' }) => () => parseCourse([{ file: '01-one.md', text }], { chapters: {} }, { 'one/first': code });
  const good = '# One\nAbout\n\n## first | First\nText\n\n### Task\n- Do it\n';
  assert.equal(build(good)().lessons.length, 1);
  assert.throws(build(good, {}), /one\/first is incomplete/);
  assert.throws(build(good.replace('### Task', '### Other')), /incomplete/);
  assert.throws(build(`${good}\n## Quiz\n? Why?\n( ) a\n( ) b\n`), /no answer/);
});
test('the README has the real numbers', () => {
  const quizzes = course.chapters.filter((c) => c.quiz.length).length;
  assert.ok(readFileSync(path.join(root, 'README.md'), 'utf8').includes(`${course.chapters.length} chapters, ${course.lessons.length} puzzles and ${quizzes} quizzes`));
});
test('the links on every screen lead somewhere, and nothing is left unfilled', () => {
  const known = new Set(['/', '/#about', ...course.steps.map((s) => s.url), ...course.chapters.map((c) => `/#${c.slug}`)]);
  const all = Object.fromEntries(course.steps.map((s) => [s.id, DAY]));
  const [first, second] = course.steps;
  const screens = [errorView('Page not found')];
  for (const store of [storeWith({}), storeWith({ done: { [first.id]: DAY }, last: second.id }), storeWith({ done: all, last: first.id })]) {
    const context = { course, store, site: { note: 'NOTE' } };
    screens.push(homeView(context), ...course.lessons.map((lesson) => lessonView({ ...context, lesson })), ...course.chapters.map((chapter) => quizView({ ...context, chapter })));
  }
  for (const { title, body } of screens) {
    for (const [, to] of body.matchAll(/href="#([^"]*)"/g)) assert.ok(known.has(to), `${title}: ${to}`);
    const ids = [...body.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${title}: an id is used twice`);
    assert.doesNotMatch(body, /undefined|\[object|NaN/, title);
  }
  const home = (state) => homeView({ course, store: storeWith(state) }).body;
  assert.match(home({}), /Start the course/);
  assert.match(home({ done: { [first.id]: DAY }, last: second.id }), /Continue<[\s\S]*1 of 17 steps done/);
  assert.match(home({ done: all }), /You have finished the whole course/);
});
test('a learner\'s saved code is shown as text', () => {
  const [lesson] = course.lessons;
  const { body } = lessonView({ course, store: storeWith({ drafts: { [lesson.id]: '</textarea><img src=x onerror=alert(1)>' } }), lesson });
  assert.doesNotMatch(body, /<img src=x/);
});
test('text becomes safe HTML', () => {
  assert.equal(markdown('# A `b`\n\nOne **two**\nthree <b>\n\n- x\n  y\n- *z*'), '<h3>A <code>b</code></h3>\n<p>One <strong>two</strong> three &lt;b&gt;</p>\n<ul><li>x y</li><li><em>z</em></li></ul>');
  assert.doesNotMatch(markdown('[a](javascript:alert(1))'), /<a/);
});
test('a quiz explains right answers, and gives nothing away for wrong ones', () => {
  const [chapter] = course.chapters;
  const right = chapter.quiz.map((q) => q.answer);
  assert.equal(gradeQuiz(chapter, right).passed, true);
  const wrong = gradeQuiz(chapter, right.map((a, i) => (i ? a : a + 1)));
  assert.equal(wrong.passed, false);
  assert.deepEqual(wrong.results[0], { correct: false, why: '' });
  assert.ok(wrong.results[1].why);
});

// Progress is saved by the names of the steps, so a renamed step would be lost for everyone who finished it.
test('every step that was ever published is still there', () => {
  const now = course.steps.map((s) => s.id);
  assert.deepEqual(steps.filter((id) => !now.includes(id)), [], 'these steps were renamed or removed, so learners would lose them');
  assert.deepEqual(now.filter((id) => !steps.includes(id)), [], 'add these new steps to test/fixtures/steps.json');
});
test('a progress file from an older, shorter course comes back', () => {
  const before = steps.slice(0, 9);
  const got = read({ done: Object.fromEntries(before.map((id) => [id, DAY])), last: before.at(-1) });
  assert.deepEqual(Object.keys(got.done).sort(), [...before].sort());
  assert.equal(got.last, before.at(-1));
});
test('a progress file brings everything back, and nothing else', () => {
  const [a, b] = course.lessons.map((l) => l.id);
  const state = { done: { [a]: DAY }, drafts: { [a]: 'fn f() {} // ≤ 🐍' }, last: b };
  assert.deepEqual(readProgress(packProgress(state, NOW), course), { ...state, saved: NOW });
  assert.deepEqual(read(`{"app":"rattle-course","version":1,"saved":"?","done":{"${a}":"nonsense","x/y":"2026","__proto__":{"${b}":"2026"}},"drafts":{"${a}":7,"${b}":"ok","x/y":"no"},"last":{}}`), { done: { [a]: NOW.toISOString() }, drafts: { [b]: 'ok' }, last: null, saved: null });
  for (const other of ['', 'not json', 'null', '3', '[]', '{"app":"rustractive","version":1}']) assert.throws(() => read(other), /isn't a progress file/, other);
  for (const version of [2, 'x', undefined]) assert.throws(() => read({ version }), /newer version/);
  for (const empty of [{}, { done: null, drafts: 'x' }, { done: { 'gone/lesson': DAY }, last: 'gone/lesson' }]) assert.throws(() => read(empty), /no progress in it/);
});
test('added progress keeps what was finished here, and takes the code of the file', () => {
  let saves = 0;
  const store = makeStore({ done: { a: '2026-02-01', b: '2026-02-01' }, drafts: { a: 'here', b: 'mine' }, last: 'a' }, () => { saves++; });
  store.merge({ done: { a: '2026-01-01', b: '2026-03-01', c: '2026-03-01' }, drafts: { a: 'file' }, last: null });
  assert.deepEqual(store.all, { done: { a: '2026-01-01', b: '2026-02-01', c: '2026-03-01' }, drafts: { a: 'file', b: 'mine' }, last: 'a' });
  store.finish('a');
  store.visit('a');
  store.saveDraft('b', 'new');
  assert.deepEqual([store.all.done.a, store.draft('b'), store.draft('toString'), store.isDone('constructor'), store.isEmpty, saves], ['2026-01-01', 'new', null, false, false, 3]);
});
test('the site code of the counter is only the first part of its address', () => assert.match(COUNTER, /^([a-z0-9][a-z0-9-]*)?$/));
