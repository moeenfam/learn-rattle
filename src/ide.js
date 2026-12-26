import { esc, highlight } from './highlight.js';
import { inline } from './markdown.js';

/** Bring the editor on the current page to life. Returns a function that shuts it down. */
export function startIde({ post }) {
  const page = new AbortController();
  const $ = (id) => document.getElementById(id);
  const box = $('editor');
  const input = $('code');
  const lesson = box.dataset.lesson;
  const { language } = box.dataset;
  const comment = language === 'antt' ? '--' : '//';
  const pad4 = language === 'antt' ? '  ' : '    ';

  /* Editor: a transparent textarea over highlighted text */
  let errors = []; // line numbers
  function paint() {
    const errorLines = new Set(errors);
    const n = input.value.split('\n').length;
    $('paint').innerHTML = `${highlight(input.value, language)}\n`;
    $('gutter').innerHTML = Array.from({ length: n }, (_, i) => `<span${errorLines.has(i + 1) ? ' class="bad"' : ''}>${i + 1}</span>`).join('');
  }

  let saveTimer = null;
  function saveSoon() {
    clearTimeout(saveTimer);
    $('saved').textContent = '';
    saveTimer = setTimeout(saveNow, 700);
  }
  async function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      await post('draft', { lesson, code: input.value });
      if (!page.signal.aborted) $('saved').textContent = 'Saved';
    } catch { if (!page.signal.aborted) $('saved').textContent = 'Not saved'; }
  }
  addEventListener('pagehide', () => { if (saveTimer) saveNow(); }, { signal: page.signal });

  box.addEventListener('input', () => { errors = []; paint(); saveSoon(); });

  // execCommand keeps the browser's own undo history working.
  function insert(text) {
    if (!document.execCommand('insertText', false, text)) {
      input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  function replaceAll(text) {
    input.focus();
    input.select();
    insert(text);
    input.setSelectionRange(0, 0);
    box.scrollTo(0, 0);
  }
  /** Rewrite every line the selection touches. */
  function editLines(fn) {
    const { value, selectionStart: a, selectionEnd: b } = input;
    const from = value.lastIndexOf('\n', a - 1) + 1;
    let to = value.indexOf('\n', b > a && value[b - 1] === '\n' ? b - 1 : b);
    if (to < 0) to = value.length;
    const before = value.slice(from, to);
    const after = fn(before.split('\n')).join('\n');
    if (after === before) return;
    input.setSelectionRange(from, to);
    insert(after);
    if (a === b) {
      const at = Math.max(from, a + after.length - before.length);
      input.setSelectionRange(at, at);
    } else input.setSelectionRange(from, from + after.length);
  }

  const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"' };
  let leaving = false;
  box.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const { value, selectionStart: a, selectionEnd: b } = input;
    const cmd = e.metaKey || e.ctrlKey;
    if (e.key === 'Escape') { leaving = true; return; }
    if (e.key === 'Tab') {
      if (leaving) return; // Escape, then Tab moves focus on
      e.preventDefault();
      if (e.shiftKey) editLines((ls) => ls.map((l) => l.replace(/^ {1,4}/, '')));
      else if (a !== b) editLines((ls) => ls.map((l) => (l ? pad4 + l : l)));
      else insert(pad4);
    } else if (cmd && e.key === '/') {
      e.preventDefault();
      editLines((ls) => {
        const off = ls.filter((l) => l.trim()).every((l) => l.trim().startsWith(comment));
        return ls.map((l) => (off ? l.replace(comment, '').replace(/^(\s*) /, '$1') : l.trim() ? l.replace(/^(\s*)/, `$1${comment} `) : l));
      });
    } else if (e.key === 'Enter' && !cmd) {
      e.preventDefault();
      const line = value.slice(value.lastIndexOf('\n', a - 1) + 1, a);
      const pad = line.match(/^\s*/)[0];
      const opens = /[{([]\s*$/.test(line);
      if (opens && /^[})\]]/.test(value.slice(b))) {
        insert(`\n${pad}    \n${pad}`);
        input.setSelectionRange(a + pad.length + 5, a + pad.length + 5);
      } else insert(`\n${pad}${opens ? '    ' : ''}`);
    } else if (!cmd && !e.altKey && a === b && value[a] === e.key && /[)\]}"]/.test(e.key)) {
      e.preventDefault(); // type over a bracket that was added for you
      input.setSelectionRange(a + 1, a + 1);
    } else if (!cmd && PAIRS[e.key] && (a !== b || /^($|[\s)\]},;])/.test(value.slice(a)))) {
      if (e.key === '"' && a === b && /[\w"\\]/.test(value[a - 1] ?? '')) return;
      e.preventDefault();
      const inner = value.slice(a, b);
      insert(e.key + inner + PAIRS[e.key]);
      input.setSelectionRange(a + 1, a + 1 + inner.length);
    } else if (e.key === 'Backspace' && a === b && a > 0 && PAIRS[value[a - 1]] === value[a]) {
      e.preventDefault();
      input.setSelectionRange(a - 1, a + 1);
      document.execCommand('delete');
    }
    leaving = false;
  });
  box.addEventListener('focusout', () => { leaving = false; });

  function goTo(line) {
    const at = input.value.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
    input.focus();
    input.setSelectionRange(at, at);
    const height = parseFloat(getComputedStyle(input).lineHeight);
    box.scrollTop = Math.max(0, (line - 4) * height);
  }

  /* Results */
  const example = (values) => (values ? `<p class="example">It goes wrong with ${Object.entries(values).map(([name, value]) => `<code>${esc(name)} = ${esc(value)}</code>`).join(' ')}</p>` : '');
  const item = (l) => `<li class="${l.ok ? 'ok' : 'no'}"><span class="flag">${l.ok ? (l.rule ? 'Yes' : 'Proved') : 'Not yet'}</span><div>${inline(l.label)}${
    l.line ? ` <button type="button" class="text" data-line="${l.line}">line ${l.line}</button>` : ''}${example(l.example)}${
    l.note ? `<p class="example">${inline(l.note)}</p>` : ''}${l.detail ? `<pre tabindex="0">${esc(l.detail)}</pre>` : ''}</div></li>`;

  let busy = false;
  async function check() {
    if (busy) return;
    busy = true;
    $('check').setAttribute('aria-disabled', 'true'); // not `disabled`, which would take the keyboard focus away
    const code = input.value;
    try {
      const data = await post('check', { lesson, code, tell: (text) => { if (!page.signal.aborted) $('status').textContent = text; } });
      if (page.signal.aborted) return; // the learner has moved to another lesson
      // Screen readers read this line out, so it has to say how a check went.
      $('status').textContent = data.passed ? 'Passed' : 'Not there yet';
      $('result').innerHTML = `<p class="verdict ${data.passed ? 'ok' : 'no'}">${data.passed ? `Everything is proved. <a href="${esc($('next').getAttribute('href'))}">Go to the next step</a>` : 'Not there yet. Here is what to look at:'}</p>
  <ul class="checks">${[...data.lines].sort((a, b) => a.ok - b.ok).map(item).join('')}</ul>`;
      $('result').scrollTop = 0;
      // On a small screen the result is further down the page than the editor.
      if (matchMedia('(max-width: 820px)').matches) $('check').parentElement.scrollIntoView({ block: 'start' });
      if (data.passed) {
        $('next').classList.remove('ghost');
        const m = document.querySelector('.menu [aria-current] .mark');
        if (m && !m.classList.contains('done')) {
          m.classList.add('done');
          m.innerHTML = '<svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg><span class="sr">Done</span>';
        }
      }
      if (input.value === code) { errors = data.lines.filter((l) => !l.ok && l.line).map((l) => l.line); paint(); }
    } catch (e) {
      if (page.signal.aborted) return;
      $('status').textContent = 'Could not check';
      $('result').innerHTML = `<p class="note">${esc(e.message)}</p>`;
    } finally {
      busy = false;
      if (!page.signal.aborted) $('check').removeAttribute('aria-disabled');
    }
  }
  $('check').addEventListener('click', check);
  addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !$('dialog').open) { e.preventDefault(); check(); }
  }, { signal: page.signal });

  // The text field keeps the focus, so the symbol lands where the learner was typing.
  $('symbols').addEventListener('mousedown', (e) => e.preventDefault());
  $('symbols').addEventListener('click', (e) => {
    const symbol = e.target.closest('button')?.dataset.symbol;
    if (!symbol) return;
    input.focus({ preventScroll: true });
    insert(symbol);
  });

  /* Dialog: solutions and resets */
  function openDialog(title, html, action) {
    $('dialog-title').textContent = title;
    $('dialog-body').innerHTML = html;
    $('dialog-actions').replaceChildren();
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'button'; b.textContent = action.label;
      b.addEventListener('click', () => { $('dialog').close(); action.run(); });
      $('dialog-actions').append(b);
    }
    $('dialog').showModal();
  }

  $('result').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.line) goTo(Number(b.dataset.line));
  });
  $('reset').addEventListener('click', () => {
    openDialog('Start over?', '<p>This replaces your code with the original. You can still undo it in the editor.</p>', {
      label: 'Replace my code',
      run: async () => replaceAll((await post('reset', { lesson })).code),
    });
  });
  $('solution').addEventListener('click', async () => {
    const { code } = await post('solution', { lesson });
    openDialog('One possible solution', `<pre class="code" tabindex="0"><code>${highlight(code, language)}</code></pre>`, { label: 'Use this code', run: () => replaceAll(code) });
  });
  paint();
  return () => { if (saveTimer) saveNow(); page.abort(); };
}
