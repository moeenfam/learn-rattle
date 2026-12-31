# Rattle for Rust developers

A free, interactive introduction to [Rattle](https://github.com/anthropics/rattle), a language like Rust in which you prove that your code can't go wrong. It has 4 chapters, 13 puzzles and 4 quizzes, and it expects you to know Rust. If you don't yet, start with [Rustractive](https://moeenfam.github.io/rustractive/).

**[Start the course](https://moeenfam.github.io/learn-rattle/)**

Everything runs in the browser. There is no server and no account, and your code never leaves the page.

> **This is an alpha version.** It may not be 100% compatible with the real Rattle.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm start
```

Then open the address it shows. The page reloads after every change.

The page itself, with its editor, quizzes and saved progress, comes from the library [Active Course Maker](https://github.com/moeenfam/active-course-maker). This repository holds only what is special about this course.

## How a puzzle is checked

1. `src/rattle.js` reads the learner's code. It knows a **small part** of Rattle: functions over unsigned numbers and `&` slices, `let`, `if`, `return`, `prove!`, `requires` and `ensures`.
2. `src/goals.js` works out what has to be proved, such as "this sum fits in a `u8`", and writes it in AnTT, Rattle's proof language.
3. AnTT itself, compiled to WebAssembly, looks for the proofs. If a claim is false, it usually finds numbers that break it.

Rattle's full compiler isn't used, because it only runs on x86-64 Linux. Steps 1 and 2 are a stand-in for it, made for this course. The syntax in the lessons follows the official guide, but **it hasn't been tried with the full compiler**.

## Progress

Finished steps and code are saved only in the learner's browser. To continue in another browser, press **Download progress** on the home page, then **Upload progress** in the other one. The file is added to what is already there. Clearing the browser's site data erases everything, and so does **Reset progress**.

## What is counted

The published course uses [GoatCounter](https://www.goatcounter.com/) to count the things below. Each is one invisible image: no cookies, no outside script, and never the learner's code or what is in their progress file. Like any web request, it does show GoatCounter the visitor's IP address and browser details. GoatCounter [says](https://www.goatcounter.com/help/privacy) it uses them for totals, such as visits per country. It keeps them in memory for up to 8 hours, to recognise repeat visits, and never stores the IP address.

| Counted as | When |
| --- | --- |
| `/learn-rattle` | The course is opened |
| `chapter-started/<chapter>` | A learner first changes, resets or checks code in a chapter, or passes its quiz |
| `chapter-finished/<chapter>` | The last missing step of a chapter is done |
| `progress-restored` | A progress file is added. The chapters in it are not counted again |
| `checker-unavailable` | The proof checker can't be downloaded when a lesson is opened |

The pages for reading are not counted. The numbers are only a rough guide. Learners who block the counter are missed, and chapters are counted again in another browser or after **Reset progress**.

Local copies and versions published elsewhere are not counted. To count your own version, change `counter` in `course.config.js`. Without it, nothing is counted.

## Change the course

| Folder | Contents |
| --- | --- |
| `course/` | The text of the lessons, one Markdown file per chapter, in order. `sources.json` has the links |
| `puzzles/` | The code of the puzzles: `puzzles/<chapter>/<lesson>/` |
| `course.config.js`, `style.css` | The name, colours, texts and other settings |
| `src/` | The code of this course: the checks, the highlighting, the logo and the symbol buttons |
| `public/` | Files that are published as they are: the proof checker |
| `checker/` | How that proof checker is built |
| `test/` | The tests |

`npm run build` makes the finished course in `dist/`, and `npm run preview` shows it. Never edit `dist/`.

`npm run picture` draws `public/share.png`, the picture that social media show with a link to the course. Run it after changing the logo, the colours or the texts in `share`.

A chapter starts with `# Title` and a summary. Each lesson is `## slug | Title`, followed by the text and these sections:

| Section | Contents |
| --- | --- |
| `### Task` | Bullet list of what to do |
| `### Require` | Optional rules for the code, one `rule => label` per line |
| `### Hint` | A hint |

A rule is one of these:

| Rule | Meaning |
| --- | --- |
| `clamp.contract` | The contract of `clamp`, with its parameters and types, is as it was in the starter. Also `.signature`, `.requires`, `.ensures` and `.body`, and several joined as `clamp.signature+body` |
| `clamp: pattern` | The regular expression matches inside `clamp` |
| `pattern` | It matches anywhere in the code. With `!` in front, it must not match |

The code goes in `puzzles/<chapter>/<lesson>/`, where both names are the slugs:

| File | Contents |
| --- | --- |
| `starter` | What the learner starts with, as `.rt` for Rattle or `.antt` for proofs. It must not pass |
| `solution` | One correct answer, with the same ending |
| `checks.txt` | Optional extra claims to prove, one `label => claim` per line, or `label => claim => proof` for AnTT. `add.requires 1 2` means the contract of `add` for those values. `newest returns readings[length readings.now - 1]` means that `newest` always gives that item |

A new chapter also needs a title and a description for search engines, under `pages` in `course.config.js`.

A `## Recap` section holds the chapter's key points, shown above its quiz. A `## Quiz` section uses `? question`, `( ) wrong`, `(x) right` and `= explanation`.

Don't rename or remove a lesson after it's published: progress is saved under its name. New steps also go in `test/fixtures/steps.json`.

## Test it

The tests need Chrome.

```bash
npm test
```

| Command | What it checks |
| --- | --- |
| `npm run test:course` | Every solution passes the real proof checker and every starter fails, and wrong answers are refused. Fails below 95% line coverage of the code that runs without a browser |
| `npm run test:browser` | The page works in Chrome, from the first click to the finished course, and contacts nothing unexpected |

GitHub Actions runs both on every push to `main` and every pull request.

## Publish it

GitHub Actions publishes the course after every push to `main`, once all tests have passed.

To publish it somewhere else, run `npm run build` and serve the `dist` folder. It has to come from a web server, because the page loads the proof checker from it.

## The proof checker

`checker/build.sh` builds AnTT again from its source, with the changes in `checker/antt.patch` and `checker/shim`.

## Licence

© 2026 learn-rattle contributors

The course is shared under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). You are free to use, copy, change and share it, as long as you:

- give credit to this course, link to the licence, and say if you changed anything
- don't use it commercially
- share your own version under the same licence

This is a summary. The full terms are in [LICENSE](LICENSE).

The `public/checker` folder is different: AnTT and its library are by Anthropic, under the [Apache License 2.0](public/checker/LICENSE), and [public/checker/NOTICE](public/checker/NOTICE) lists the work of others in it.

## Credits

The lessons are original, and follow the official [guide to Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md) and the [AnTT primer](https://github.com/anthropics/rattle/blob/main/antt/docs/primer.md). This is an independent course, not affiliated with Anthropic, the Rust project or the Rust Foundation.

Made proudly with the help of [Claude Code](https://claude.com/claude-code). 🧡
