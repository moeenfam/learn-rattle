// Everything that makes this the Rattle course. The page itself comes from Active Course Maker, whose README explains the settings.
import { defineCourse } from 'active-course-maker';
import { checkLesson, loadChecker } from './src/checker.js';
import { parseChecks, shown } from './src/grade.js';
import { highlight } from './src/highlight.js';
import { favicon, logo } from './src/logo.js';
import { symbolButtons } from './src/symbols.js';

const EARLY = 'This is an early version. It may not be 100% compatible with the real Rattle.';
const about = `<section class="sources" id="about"><h2>What this page checks</h2>
<p>Rattle was released in December 2026 as a research preview, and its full compiler only runs on Linux. So this page has a small stand-in for the compiler. It understands functions over numbers and slices, and works out what has to be proved.</p>
<p>The proofs themselves are real. AnTT, the proof checker that comes with Rattle, runs here in your browser, and it has the last word on every answer. The syntax in the lessons follows the official guide, but it hasn't been tried with the full compiler. <strong>This is an alpha version, so it may not be 100% compatible with the real Rattle.</strong></p></section>
`;
const counting = ' <a href="https://www.goatcounter.com/" target="_blank" rel="noreferrer">GoatCounter</a> counts visits, chapters started and finished, uploaded progress files and failed downloads of the checker. It uses no cookies and never receives your code. Like any website, it sees your IP address and browser details. It uses them for totals, such as visits per country. It says it keeps them in memory for up to 8 hours, to recognise repeat visits, and never stores your IP address (<a href="https://www.goatcounter.com/help/privacy" target="_blank" rel="noreferrer">its privacy page</a>).';

export default defineCourse({
  id: 'rattle-course', // progress is saved under this name, so changing it would lose everyone's progress
  name: 'Rattle for Rust developers',
  title: 'Learn Rattle: a free course for Rust developers',
  description: (course) => `Learn Rattle, Anthropic's programming language like Rust with proofs. A free, interactive course for Rust developers: ${course.lessons.length} short puzzles in your browser.`,
  // After changing these texts, the logo or the colours: npm run picture
  share: { url: 'https://moeenfam.github.io/learn-rattle/', text: 'Rust with proofs: a free, interactive course in your browser' },
  // Each chapter is also a normal page, for search engines. Titles say what people search for.
  pages: {
    name: 'Learn Rattle', // shorter in the search results
    search: {
      promises: ['Integer overflow in Rattle: requires instead of panics', "In Rust, a sum that doesn't fit panics or wraps around. In Rattle, you prove that it can't happen. Learn requires, the first half of a contract, with puzzles."],
      results: ['Contracts in Rattle: promise a result with ensures', 'Say what a function gives back with ensures, and let the proof find the bug. Contracts in Rattle, the language like Rust with proofs, with short puzzles.'],
      callers: ['Rattle contracts for callers, and slices without bounds checks', 'What a caller knows about a Rattle function, how an if can prove a promise, and indexing without a bounds check. With the famous bug in binary search.'],
      proofs: ['AnTT for beginners: your first proofs in Rattle', 'AnTT is the proof language that comes with Rattle. Learn why a fact is a type, how a tactic finds proofs, and how to write one by hand, if you know Rust.'],
    },
    intro: '<p>You need to know some Rust. If you don\'t yet, start with the free course <a href="https://moeenfam.github.io/rustractive/">Rustractive</a>.</p>',
    footer: '<p>This course is an alpha version. It may not be 100% compatible with the real Rattle. <a href="https://github.com/moeenfam/learn-rattle/issues">Report a mistake</a>. Free under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" rel="license">CC BY-NC-SA 4.0</a>. Not affiliated with Anthropic, the makers of <a href="https://github.com/anthropics/rattle">Rattle</a>.</p>',
    css: 'h1 { color: var(--link); }',
    facts: {
      isAccessibleForFree: true,
      license: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
      about: { '@type': 'ComputerLanguage', name: 'Rattle', url: 'https://github.com/anthropics/rattle' },
      coursePrerequisites: 'Basic knowledge of Rust',
      provider: { '@type': 'Person', name: 'moeenfam', url: 'https://github.com/moeenfam' },
    },
  },
  logo,
  favicon,
  theme: {
    bg: 'light-dark(#fff, #161b33)',
    ink: 'light-dark(#1a2040, #e9ebf7)',
    soft: 'light-dark(#545b7c, #b0b7d9)',
    line: 'light-dark(#d9dced, #39416b)',
    tint: 'light-dark(#eef0fa, #262d52)',
    link: 'light-dark(#24306b, #a9b8ff)',
    backdrop: 'rgb(10 12 30 / .6)',
    accent: '#f7b538',
    accentHover: '#ffc85f',
    onAccent: '#2a1c00',
    hover: 'rgb(140 155 220 / .2)',
    number: 'light-dark(#a86a00, var(--accent))',
    hero: '#24306b',
    track: '#141c45',
    bar: '#24306b',
    deep: '#10142b',
    deepBar: '#1a2148',
    deepLine: '#30386a',
    deepSoft: '#b0b7d9',
    code: '#e9ebf7',
    codeDetail: '#d5daf2',
    gutter: '#8d95bd',
    selection: 'rgb(150 170 255 / .34)',
    tComment: '#98a0c8',
    tString: '#c5e59a',
    tKeyword: '#ffb86b',
    tType: '#8fd9ff',
    tFunction: '#b9c4ff',
    tNumber: '#f5dc84',
    tAttribute: '#d7b8ff',
  },
  bar: {
    brand: 'Rattle<span class="long"> for Rust developers</span>',
    extra: `\n  <a class="alpha" href="#/#about" title="${EARLY}">Alpha</a>`,
  },
  home: {
    heading: 'Rattle for Rust developers <span class="alpha">Alpha version</span>',
    intro: (course) => `Rattle is Rust with proofs. In plain Rattle, code that could overflow or go out of bounds doesn't build. Learn the basics in ${course.lessons.length} short puzzles, checked in your browser by Rattle's own proof checker.</p>
    <p><strong>You don't know Rust yet?</strong> Then we recommend the free course <a href="https://moeenfam.github.io/rustractive/" target="_blank" rel="noreferrer">Rustractive</a> first.`,
    underButtons: `<p class="where">${EARLY}</p>\n    `,
    sections: () => about,
    sourcesTitle: 'More about Rattle',
    sourcesIntro: 'All of these are free.',
    note: ({ counted }) => `Free to use, with no account. Your code is checked in this browser and never leaves it, and your progress is saved only here.${counted ? counting : ''} The proof checker is AnTT, from <a href="https://github.com/anthropics/rattle" target="_blank" rel="noreferrer">Rattle by Anthropic</a>, changed to run in a browser and used under <a href="checker/LICENSE" target="_blank">the Apache License 2.0</a>. You may share and adapt the course itself with credit, but not commercially, under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="license noreferrer">CC BY-NC-SA 4.0</a>. This is an independent course, not affiliated with Anthropic, the Rust project or the Rust Foundation.`,
  },
  texts: {
    checking: 'Proving…',
    idle: 'Press Check to have your code proved. Nothing is run: a proof covers every possible value at once.',
    passed: 'Everything is proved.',
    failed: 'Could not check',
    noscript: 'This interactive course needs JavaScript. You can read <a href="https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md">the official Rattle guide</a> without it.',
  },

  languages: {
    rt: { file: 'lib.rt', label: 'Rattle code', comment: '//', indent: 4 },
    antt: { file: 'proofs.antt', label: 'AnTT code', comment: '--', indent: 2 },
  },
  highlight,
  editorToolbar: symbolButtons,

  // A puzzle can have a checks.txt, with extra claims that have to be proved.
  addToLesson: (lesson, { checks }) => ({ checks: parseChecks(checks) }),
  check: async ({ lesson, code, tell }) => shown(await checkLesson(lesson, code, tell)),
  // Opening a lesson starts the download of the proof checker. If that fails, pressing Check says why.
  onLesson: ({ count }) => { loadChecker().catch(() => count('checker-unavailable')); },

  /**
   * GoatCounter counts visits to the published course. `code` is the site's name at goatcounter.com. To count your own
   * version, change `code`, `host` and `path`. Without `counter`, nothing is counted.
   */
  counter: { code: 'learn-rattle', host: 'moeenfam.github.io', path: '/learn-rattle' },
  security: { connect: ["'self'"], script: ["'wasm-unsafe-eval'"], worker: ['blob:'] },
});
