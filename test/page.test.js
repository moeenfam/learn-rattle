// Uses the finished page in a real Chrome, the way a learner would.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { launch } from 'active-course-maker/testing';
import { puzzles, root, settings, source } from './support/course.js';

const { files } = source;
let chrome;
before(async () => { chrome = await launch({ root, settings }); });
after(() => chrome?.close());
const finish = async (page) => assert.deepEqual(await page.close(), []);

test('a learner solves the whole course', async () => {
  const page = await chrome.open();
  await page.click('.hero .button');
  for (const [i, id] of ['no-runtime-checks', 'not-too-strict', 'dividing', 'quiz', 'ensures', 'a-weak-promise', 'find-the-bug', 'quiz', 'test-first', 'only-the-contract', 'the-middle', 'slices', 'quiz', 'facts-are-types', 'a-false-claim', 'by-hand', 'quiz'].entries()) {
    await page.until((n) => document.querySelector('.step')?.textContent === `Step ${n} of 17`, i + 1);
    if (id === 'quiz') {
      const chapter = await page.evaluate(() => document.getElementById('quiz').dataset.chapter);
      const answers = files.find((f) => f.file.includes(chapter)).text.split('\n? ').slice(1)
        .map((q) => q.split('\n').filter((l) => /^\((x| )\)/.test(l)).findIndex((l) => l.startsWith('(x)')));
      for (const [q, a] of answers.entries()) await page.click(`input[name=q${q}][value="${a}"]`);
      await page.click('#quiz .button');
      await page.until(() => document.getElementById('score').textContent.startsWith('All correct'));
    } else {
      await page.go('#check');
      assert.equal(await page.text('#status'), 'Not there yet', id);
      await page.write(puzzles[(await page.evaluate(() => document.getElementById('editor').dataset.lesson))].solution);
      await page.go('#check');
      assert.equal(await page.text('#status'), 'Passed', `${id}: ${await page.text('#result')}`);
    }
    await page.click('#next');
  }
  await page.until(() => document.querySelector('.where')?.textContent === 'You have finished the whole course.');
  await page.reload();
  assert.match(await page.text('.meter'), /17 of 17/);
  const saved = JSON.parse(readFileSync(await page.download('#download'), 'utf8'));
  assert.equal(Object.keys(saved.done).length, 17);
  await finish(page);
});
test('a failed check shows the numbers, and leads to the line', async () => {
  const page = await chrome.open();
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.go('#check');
  assert.match(await page.text('.checks'), /The sum fits in u8 line 3\s+It goes wrong with a = \d+ b = \d+/);
  assert.equal(await page.text('.gutter .bad'), '3');
  await page.click('.checks [data-line]');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'code');
  await finish(page);
});
test('the symbol buttons type at the cursor', async () => {
  const page = await chrome.open();
  await page.visit('#/learn/results/ensures');
  await page.write('n ');
  await page.click('[data-symbol="≡"]');
  await page.type(' 1');
  assert.equal(await page.code(), 'n ≡ 1');
  await page.until(() => document.getElementById('saved').textContent === 'Saved');
  await page.reload(await page.evaluate(() => location.href));
  assert.equal(await page.code(), 'n ≡ 1');
  await finish(page);
});
test('code that can\'t be read is explained at once', async () => {
  const page = await chrome.open();
  await page.visit('#/learn/results/ensures');
  await page.write('fn double(n: u8) -> u8\n    requires { n <= 127 }\n{ n + n }');
  await page.go('#check');
  assert.match(await page.text('#result'), /In a contract, write ≤ for "at most"\. line 2/);
  await finish(page);
});
test('nothing is wider than a phone', async () => {
  const page = await chrome.open({ width: 375, height: 750 });
  for (const hash of ['#/', '#/learn/results/a-weak-promise', '#/learn/results/quiz']) {
    await page.visit(hash);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375, hash);
  }
  await finish(page);
});

test('a check on a phone shows its result', async () => {
  const page = await chrome.open({ width: 375, height: 700 });
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.go('#check');
  const [verdict, foot] = await page.evaluate(() => ['.verdict', '.foot'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
  assert.ok(verdict.top >= 0 && verdict.bottom < foot.top, `${verdict.top} to ${verdict.bottom}, footer at ${foot.top}`);
  await finish(page);
});
test('without the proof checker, the page says so, and can try again', async () => {
  const page = await chrome.open();
  page.expectNetworkErrors = true;
  page.blocked = ['antt.wasm.gz'];
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.go('#check');
  assert.match(await page.text('#result'), /could not be loaded. Check your connection/);
  assert.equal(await page.text('#status'), 'Could not check');
  page.blocked = [];
  await page.go('#check');
  assert.equal(await page.text('#status'), 'Not there yet');
  await finish(page);
});
test('progress moves to another browser', async () => {
  const page = await chrome.open();
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.write(puzzles['promises/no-runtime-checks'].solution);
  await page.go('#check');
  await page.visit('#/');
  const file = await page.download('#download');
  await finish(page);
  const other = await chrome.open();
  await other.choose('#upload', file);
  await other.until(() => document.getElementById('moved').textContent.includes('finished 1 of 17'));
  await other.visit('#/learn/promises/no-runtime-checks');
  assert.equal(await other.code(), puzzles['promises/no-runtime-checks'].solution);
  await other.visit('#/');
  writeFileSync(file, JSON.stringify({ app: 'something-else', version: 1 }));
  await other.choose('#upload', file);
  await other.until(() => document.getElementById('moved').textContent.includes("isn't a Rattle for Rust developers progress file"));
  await finish(other);
});
test('the alpha notice is on the home page and in each lesson', async () => {
  const page = await chrome.open();
  assert.match(await page.text('.hero'), /Rattle for Rust developers\s+Alpha version[\s\S]+This is an early version. It may not be 100% compatible with the real Rattle/);
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.click('.bar .alpha');
  await page.until(() => document.getElementById('about')?.getBoundingClientRect().top < innerHeight);
  await finish(page);
});
test('nothing overlaps in the bar of a very narrow phone', async () => {
  const page = await chrome.open({ width: 320, height: 600 });
  await page.visit('#/learn/callers/the-middle');
  const [brand, alpha, menu] = await page.evaluate(() => ['.brand', '.bar .alpha', '.menu'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
  assert.ok(alpha.left - brand.right >= 6 && menu.left - alpha.right >= 6 && menu.right <= 320, JSON.stringify([brand.right, alpha.left, alpha.right, menu.left, menu.right]));
  await finish(page);
});
test('visits and chapters are counted, and a blocked counter changes nothing', async () => {
  const page = await chrome.open({ url: chrome.live });
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.write(puzzles['promises/no-runtime-checks'].solution);
  await page.go('#check');
  assert.equal(await page.text('#status'), 'Passed');
  assert.deepEqual(page.counted, ['/learn-rattle', 'chapter-started/promises']);
  await finish(page);
});
test('a failed download of the checker is counted, but not when the learner is leaving', async () => {
  for (const leaving of [true, false]) {
    const page = await chrome.open({ url: chrome.live });
    page.expectNetworkErrors = true;
    page.blocked = ['antt.wasm.gz'];
    if (leaving) await page.evaluate(() => { dispatchEvent(new Event('pagehide')); });
    await page.visit('#/learn/promises/no-runtime-checks');
    await page.go('#check'); // waits for the same download, or tries it again
    assert.equal(page.counted.includes('checker-unavailable'), !leaving, `leaving: ${leaving}`);
    await finish(page);
  }
});
test('an answer that is proved but breaks a rule of the lesson does not pass', async () => {
  const page = await chrome.open();
  await page.visit('#/learn/proofs/by-hand');
  await page.write(puzzles['proofs/by-hand'].solution.replace('(both.1, both.0)', '(omega, omega)'));
  await page.go('#check');
  assert.equal(await page.text('#status'), 'Not there yet');
  assert.match(await page.text('#result'), /Not yet\s+Uses no tactic/);
  assert.match(await page.text('#result'), /Proved\s+The proof of swap/);
  await finish(page);
});
test('an upload adds to what is here, is counted, and only a reset erases it', async () => {
  const page = await chrome.open({ url: chrome.live });
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.write(puzzles['promises/no-runtime-checks'].solution);
  await page.go('#check');
  await page.visit('#/');
  const file = await page.download('#download');
  writeFileSync(file, JSON.stringify({ app: 'rattle-course', version: 1, done: { 'results/ensures': '2026-12-26T00:00:00.000Z' }, drafts: {}, last: null }));
  await page.choose('#upload', file);
  await page.click('#upload-yes');
  await page.until(() => document.getElementById('moved').textContent.includes('finished 2 of 17'));
  assert.ok(page.counted.includes('progress-restored'));
  await page.reload();
  assert.match(await page.text('.meter'), /2 of 17/);
  await page.click('#forget');
  await page.click('#forget-yes');
  await page.until(() => !document.querySelector('.meter'));
  await page.reload();
  assert.equal(await page.text('.meter'), null);
  await page.visit('#/learn/promises/no-runtime-checks');
  assert.equal(await page.code(), puzzles['promises/no-runtime-checks'].starter);
  await finish(page);
});
test('the keyboard can leave the editor', async () => {
  const page = await chrome.open();
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.write('a');
  await page.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'code');
  const before = await page.code();
  assert.notEqual(before, 'a');
  await page.press('Escape', 'Tab');
  assert.notEqual(await page.evaluate(() => document.activeElement.id), 'code');
  assert.equal(await page.code(), before);
  await finish(page);
});
test('a click outside closes the list of lessons', async () => {
  const page = await chrome.open();
  await page.visit('#/learn/promises/no-runtime-checks');
  await page.click('.menu summary');
  assert.equal(await page.evaluate(() => document.querySelector('.menu').open), true);
  await page.click('.read h1');
  assert.equal(await page.evaluate(() => document.querySelector('.menu').open), false);
  await finish(page);
});
test('the published folder has the licence of the proof checker', () => {
  for (const name of ['LICENSE', 'NOTICE']) assert.equal(readFileSync(`${root}/dist/checker/${name}`, 'utf8'), readFileSync(`${root}/public/checker/${name}`, 'utf8'));
});
