// Every screen of the site. A view is { title, cls, body }; main.js puts it into the page.
import { logo } from './logo.js';
import { esc, highlight } from './highlight.js';
import { inline, markdown } from './markdown.js';

export const NAME = 'Rattle for Rust developers';

const tick = '<svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>';
const mark = (done) => `<span class="mark${done ? ' done' : ''}">${done ? `${tick}<span class="sr">Done</span>` : ''}</span>`;

const outside = (url, title) => `<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(title)}</a>`;
const readMore = (chapter) => (chapter.sources.length
  ? `<section class="more"><h2>Read more</h2><ul>${chapter.sources.map(([t, u]) => `<li>${outside(u, t)}</li>`).join('')}</ul></section>` : '');

const recap = (chapter, title) => (chapter.recap ? `<section class="recap"><h2>${title}</h2>${markdown(chapter.recap)}</section>` : '');

export function homeView({ course, store, site }) {
  const total = course.steps.length;
  const done = course.steps.filter((s) => store.isDone(s.id)).length;
  const last = course.steps.find((s) => s.id === store.last);
  const next = last && !store.isDone(last.id) ? last : course.steps.find((s) => !store.isDone(s.id));
  const started = done > 0 || last;
  const target = next ?? course.steps[0];
  return {
    title: NAME, cls: 'home', body: `
<header class="hero"><div class="wrap">
  <div>
    <h1>${NAME} <span class="alpha">Alpha version</span></h1>
    <p>Rattle is Rust with proofs. In plain Rattle, code that could overflow or go out of bounds doesn't build. Learn the basics in ${course.lessons.length} short puzzles, checked in your browser by Rattle's own proof checker.</p>
    <p class="actions"><a class="button" href="#${target.url}">${next ? (started ? 'Continue' : 'Start the course') : 'Review from the start'}</a></p>
    ${started ? `<p class="where">${next ? `Next: ${esc(target.title)}` : 'You have finished the whole course.'}</p>
    <div class="meter"><progress max="${total}" value="${done}" aria-label="Course progress"></progress><span>${done} of ${total} steps done</span></div>` : ''}
    <p class="where">This is an early version. It may not be 100% compatible with the real Rattle.</p>
    ${store.isEmpty ? '<p class="where"><button type="button" class="text" id="move-in">Continue from another browser</button></p>' : ''}
  </div>
  ${logo}
</div></header>
<main class="wrap chapters">
${course.chapters.map((c) => {
    const steps = course.steps.filter((s) => s.id.startsWith(`${c.slug}/`));
    const n = steps.filter((s) => store.isDone(s.id)).length;
    return `<section class="chapter" id="${c.slug}">
  <div class="about"><span class="num" aria-hidden="true">${c.number}</span><div><h2>${esc(c.title)}</h2><p>${inline(c.summary)}</p><p class="count">${n} of ${steps.length} done</p></div></div>
  <ol>${steps.map((s) => `<li><a href="#${s.url}">${mark(store.isDone(s.id))}<span>${esc(s.id.endsWith('/quiz') ? 'Quiz' : s.title)}</span></a></li>`).join('')}</ol>
</section>`;
  }).join('\n')}
<section class="sources" id="about"><h2>What this page checks</h2>
<p>Rattle was released in December 2026 as a research preview, and its full compiler only runs on Linux. So this page has a small stand-in for the compiler. It understands functions over numbers and slices, and works out what has to be proved.</p>
<p>The proofs themselves are real. AnTT, the proof checker that comes with Rattle, runs here in your browser, and it has the last word on every answer. The syntax in the lessons follows the official guide, but it hasn't been tried with the full compiler. <strong>This is an alpha version, so it may not be 100% compatible with the real Rattle.</strong></p></section>
<section class="sources" id="sources"><h2>More about Rattle</h2>
<p>All of these are free.</p>
<ul>${course.sources.map((r) => `<li>${outside(r.url, r.title)}<p>${esc(r.about)}</p></li>`).join('')}</ul></section>
<section class="sources" id="your-progress"><h2>Your progress</h2>
<p>${store.isEmpty ? 'Already started in another browser? Download your progress there, then upload the file here.' : 'Your finished steps and code are saved only in this browser. To continue in another one, download your progress here, then upload the file there.'}</p>
<p class="actions">${store.isEmpty ? '' : '<button type="button" class="button ghost" id="download">Download progress</button>'}
<button type="button" class="button ghost" id="upload">Upload progress</button>
${store.isEmpty ? '' : '<button type="button" class="button ghost" id="forget">Reset progress</button>'}</p>
<input type="file" id="upload-file" accept=".json,application/json" aria-label="Progress file" hidden>
<p id="moved" role="status"></p></section>
<dialog id="upload-dialog" aria-labelledby="upload-title" aria-describedby="upload-about"><form method="dialog"><h2 id="upload-title">Add this progress?</h2><button class="text">Cancel</button></form>
<p id="upload-about"></p>
<p class="actions"><button type="button" class="button" id="upload-yes">Add progress</button></p></dialog>
${store.isEmpty ? '' : `<dialog id="forget-dialog" aria-labelledby="forget-title" aria-describedby="forget-about"><form method="dialog"><h2 id="forget-title">Reset all progress?</h2><button class="text">Cancel</button></form>
<p id="forget-about">This erases your ${done} finished ${done === 1 ? 'step' : 'steps'} and all the code you have written here. It can't be undone.</p>
<p><button type="button" class="button" id="forget-yes">Erase my progress</button></p></dialog>`}
${site?.note ? `<p class="site-note">${site.note}</p>` : ''}
</main>`,
  };
}

function topBar({ course, store, chapter, current }) {
  const steps = course.steps.filter((s) => s.id.startsWith(`${chapter.slug}/`));
  return `<header class="bar">
  <a class="brand" href="#/">Rattle<span class="long"> for Rust developers</span></a>
  <a class="alpha" href="#/#about" title="This is an early version. It may not be 100% compatible with the real Rattle.">Alpha</a>
  <details class="menu"><summary>${chapter.number}. ${esc(chapter.title)}</summary>
    <nav aria-label="Lessons in this chapter"><ol>${steps.map((s) => `<li><a href="#${s.url}"${s.id === current ? ' aria-current="page"' : ''}>${mark(store.isDone(s.id))}<span>${esc(s.id.endsWith('/quiz') ? 'Quiz' : s.title)}</span></a></li>`).join('')}</ol>
    <a class="all" href="#/#${chapter.slug}">All chapters</a></nav>
  </details>
</header>`;
}

function footer(course, id, done) {
  const i = course.steps.findIndex((s) => s.id === id);
  const [prev, next] = [course.steps[i - 1], course.steps[i + 1]];
  return `<footer class="foot">
  ${prev ? `<a class="button ghost" href="#${prev.url}">Back</a>` : '<span></span>'}
  <span class="step">Step ${i + 1} of ${course.steps.length}</span>
  <a class="button ${done ? '' : 'ghost'}" id="next" href="${next ? `#${next.url}` : '#/'}">${next ? 'Next' : 'Finish'}</a>
</footer>`;
}

const SYMBOLS = [['≡', 'equals'], ['≤', 'at most'], ['×', 'and'], ['⊎', 'or'], ['→', 'if, then'], ['≢', 'not equal'], ['ℕ', 'whole numbers']];

const ide = ({ code, lesson }) => `<section class="ide" aria-label="Code editor">
  <div class="tools"><span class="file">${lesson.language === 'antt' ? 'proofs.antt' : 'lib.rt'}</span><span id="saved" role="status"></span>
    <button type="button" class="text" id="reset">Reset</button>
    <button type="button" class="text" id="solution">Solution</button></div>
  <div class="symbols" id="symbols" role="group" aria-label="Insert a symbol">${SYMBOLS.map(([s, name]) => `<button type="button" data-symbol="${s}" title="${name}" aria-label="${s}, ${name}">${s}<span aria-hidden="true">${name}</span></button>`).join('')}</div>
  <div class="editor" id="editor" data-lesson="${esc(lesson.id)}" data-language="${lesson.language}">
    <pre class="gutter" id="gutter" aria-hidden="true">${code.split('\n').map((_, i) => `<span>${i + 1}</span>`).join('')}</pre>
    <div class="layers"><pre id="paint" aria-hidden="true">${highlight(code, lesson.language)}\n</pre><textarea id="code" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="${lesson.language === 'antt' ? 'AnTT' : 'Rattle'} code" aria-describedby="keys">\n${esc(code)}</textarea></div>
  </div>
  <p class="sr" id="keys">Tab indents. Press Escape and then Tab to leave the editor.</p>
  <div class="runbar">
    <button type="button" class="button" id="check" title="Command or Control + Enter">Check</button>
    <span id="status" role="status"></span>
  </div>
  <div class="result" id="result" tabindex="0" aria-label="Result"><p class="idle">Press Check to have your code proved. Nothing is run: a proof covers every possible value at once.</p></div>
</section>
<dialog id="dialog" aria-labelledby="dialog-title"><form method="dialog"><h2 id="dialog-title"></h2><button class="text">Close</button></form><div id="dialog-body"></div><p id="dialog-actions"></p></dialog>`;

export function lessonView({ course, store, lesson }) {
  const code = store.draft(lesson.id) ?? lesson.starter;
  return {
    title: `${lesson.title} | ${NAME}`, cls: 'work', body: `
${topBar({ course, store, chapter: lesson.chapter, current: lesson.id })}
<main class="split">
  <article class="read" tabindex="0" aria-label="Lesson">
    <h1>${esc(lesson.title)}</h1>
    ${markdown(lesson.prose)}
    <section class="task"><h2>Your task</h2>${markdown(lesson.task)}
    ${lesson.hint ? `<details><summary>Show a hint</summary>${markdown(lesson.hint)}</details>` : ''}</section>
    ${readMore(lesson.chapter)}
  </article>
  ${ide({ code, lesson })}
</main>
${footer(course, lesson.id, store.isDone(lesson.id))}`,
  };
}

export function quizView({ course, store, chapter }) {
  const id = `${chapter.slug}/quiz`;
  return {
    title: `${chapter.title} quiz | ${NAME}`, cls: 'quiz', body: `
${topBar({ course, store, chapter, current: id })}
<main class="narrow">
  <h1>Quiz: ${esc(chapter.title)}</h1>
  ${recap(chapter, 'What you learned')}
  <form id="quiz" data-chapter="${chapter.slug}">
  ${chapter.quiz.map((q, i) => `<fieldset data-q="${i}"><legend>${markdown(q.text)}</legend>
    ${q.options.map((o, j) => `<label><input type="radio" name="q${i}" value="${j}" required><span>${inline(o)}</span></label>`).join('')}
    <div class="why" role="status"></div></fieldset>`).join('')}
  <p class="actions"><button class="button">Check answers</button> <span id="score" role="status"></span></p>
  </form>
  ${readMore(chapter)}
</main>
${footer(course, id, store.isDone(id))}`,
  };
}

export const errorView = (message) => ({
  title: `${message} | ${NAME}`, cls: 'quiz',
  body: `<header class="bar"><a class="brand" href="#/">${NAME}</a></header><main class="narrow"><h1>${esc(message)}</h1><p><a href="#/">Go to the course overview</a></p></main>`,
});
