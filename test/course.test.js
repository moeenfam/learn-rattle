// Checks everything that needs no proof checker and no browser: the lessons, the screens, and progress from older versions.
// The parts that every course shares, such as Markdown and quizzes, are tested in Active Course Maker.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { EMPTY, createViews, makeStore, readProgress } from 'active-course-maker/internal';
import { shown } from '../src/grade.js';
import { course, puzzles, root, settings } from './support/course.js';

const { errorView, homeView, lessonView, quizView } = createViews(settings);
const steps = JSON.parse(readFileSync(path.join(root, 'test/fixtures/steps.json'), 'utf8'));
const NOW = new Date('2026-12-27T10:00:00.000Z');
const DAY = '2026-12-26T03:04:05.000Z';
const read = (file) => readProgress(typeof file === 'string' ? file : JSON.stringify({ app: 'rattle-course', version: 1, ...file }), course, settings, NOW);
const storeWith = (state, save = () => {}) => makeStore({ ...structuredClone(EMPTY), ...state }, save);

test('every lesson and chapter is complete', () => {
  assert.deepEqual(Object.keys(puzzles).sort(), course.lessons.map((l) => l.id).sort(), 'each puzzle folder belongs to a lesson');
  for (const l of course.lessons) assert.ok(l.prose && l.task && l.hint && l.language && l.starter !== l.solution && l.require.every((r) => r.message), l.id);
  for (const c of course.chapters) {
    assert.ok(c.summary && c.recap && c.sources.length && c.quiz.length, c.slug);
    for (const q of c.quiz) assert.ok(q.text && q.why && q.options.length > 1 && q.answer >= 0, q.text);
  }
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
    const context = { course, store };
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
test('a progress file from the first version still works, and nothing else does', () => {
  const [a, b] = course.lessons.map((l) => l.id);
  const state = { done: { [a]: DAY }, drafts: { [a]: 'fn f() {} // ≤ 🐍' }, last: b };
  assert.deepEqual(read({ saved: NOW.toISOString(), ...state }), { ...state, saved: NOW });
  assert.deepEqual(read(`{"app":"rattle-course","version":1,"saved":"?","done":{"${a}":"nonsense","x/y":"2026","__proto__":{"${b}":"2026"}},"drafts":{"${a}":7,"${b}":"ok","x/y":"no"},"last":{}}`), { done: { [a]: NOW.toISOString() }, drafts: { [b]: 'ok' }, last: null, saved: null });
  for (const other of ['', 'not json', 'null', '3', '[]', '{"app":"rustractive","version":1}']) assert.throws(() => read(other), /isn't a Rattle for Rust developers progress file/, other);
  for (const version of [2, 'x', undefined]) assert.throws(() => read({ version }), /newer version/);
  for (const empty of [{}, { done: null, drafts: 'x' }, { done: { 'gone/lesson': DAY }, last: 'gone/lesson' }]) assert.throws(() => read(empty), /no progress in it/);
});
test('progress keeps the name it has always been saved under', () => assert.equal(settings.id, 'rattle-course'));
test('a result shows what needs attention first, with the numbers that break it', () => {
  const lines = [
    { ok: true, label: 'fits' }, { ok: true, label: 'rule', rule: true },
    { ok: false, label: 'sum', line: 3, example: { a: '200', b: '56' }, note: 'left out' }, { ok: false, label: 'other', note: 'why', detail: 'more' },
  ];
  const { passed, checks } = shown({ passed: false, lines });
  assert.equal(passed, false);
  assert.deepEqual(checks.map((c) => [c.label, c.ok, c.flag, c.line, c.note, c.detail]), [
    ['sum', false, null, 3, 'It goes wrong with `a = 200` `b = 56`', undefined], ['other', false, null, undefined, 'why', 'more'],
    ['fits', true, 'Proved', undefined, undefined, undefined], ['rule', true, 'Yes', undefined, undefined, undefined],
  ]);
});
