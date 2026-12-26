// Reads the course from disk: the text of the lessons from course/, and their code from puzzles/<chapter>/<lesson>/.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const LANGUAGES = { rt: 'rattle', antt: 'antt' };
export function readCourseFiles(root) {
  const read = (...f) => readFileSync(path.join(root, ...f), 'utf8');
  const list = (...dir) => readdirSync(path.join(root, ...dir)).filter((f) => !f.startsWith('.')).sort();
  const puzzles = {};
  for (const chapter of list('puzzles')) {
    for (const lesson of list('puzzles', chapter)) {
      const puzzle = puzzles[`${chapter}/${lesson}`] = {};
      for (const file of list('puzzles', chapter, lesson)) {
        const [name, type] = file.split('.');
        puzzle[name] = read('puzzles', chapter, lesson, file);
        if (LANGUAGES[type]) puzzle.language = LANGUAGES[type];
      }
    }
  }
  return {
    files: list('course').filter((f) => f.endsWith('.md')).map((file) => ({ file, text: read('course', file) })),
    sources: JSON.parse(read('course', 'sources.json')),
    puzzles,
  };
}
