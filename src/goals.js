// Turns the functions that rattle.js read into an AnTT file: one theorem for each thing that has to be proved.
// The real Rattle compiler does this from its own intermediate code. This is a small stand-in for lessons.
import { CodeError, LIMITS, parse } from './rattle.js';

/** What every generated file begins with. Contracts may use these names, as they may in Rattle. */
export const PRELUDE = `from Prim.Native.Nat use max, min, suc, zero, ℕ, ◌%◌, ◌*◌, ◌+◌, ◌-◌, ◌/◌, ◌<◌, ◌≤◌
from std.Logic use inl, inr, ◌↔◌, ◌≢◌, ◌⊎◌
from std.Path use refl, ◌≡◌

infixr 67 ◌∷◌
data List (A : Type 0) : Type 0 where
  [] : List A
  ◌∷◌ : A → List A → List A

infix 50 ◌>◌ ◌≥◌
abbrev ◌>◌ : ℕ → ℕ → Type 0
a > b = b < a
abbrev ◌≥◌ : ℕ → ℕ → Type 0
a ≥ b = b ≤ a
length : List ℕ → ℕ
length [] = zero
length (x ∷ xs) = suc (length xs)
record Shared (A : Type 0) : Type 0 where
  now : A
`;
const TACTIC = 'first_of (omega, grind, grind_qf)';
const SLICE = 'Shared (List ℕ)';
const wrap = (term) => (/^[^\s()]+$/.test(term) ? term : `(${term})`);
const mathType = (type) => (type.slice ? SLICE : 'ℕ');
/** What the type alone says of a value. */
const range = (name, type) => (type.slice ? `length ${name}.now ≤ usize-limit` : `${name} < ${LIMITS[type.name]}`);
const COMPARE = {
  '<': [(a, b) => `${a} < ${b}`, (a, b) => `${b} ≤ ${a}`],
  '>': [(a, b) => `${b} < ${a}`, (a, b) => `${a} ≤ ${b}`],
  '<=': [(a, b) => `${a} ≤ ${b}`, (a, b) => `${b} < ${a}`],
  '>=': [(a, b) => `${b} ≤ ${a}`, (a, b) => `${a} < ${b}`],
  '==': [(a, b) => `${a} ≡ ${b}`, (a, b) => `${a} ≢ ${b}`],
  '!=': [(a, b) => `${a} ≢ ${b}`, (a, b) => `${a} ≡ ${b}`],
};
const NAMES = { '+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '%': 'take a remainder' };

/** Follows every path through a function, and collects a goal wherever Rattle would ask for a proof. */
function goalsOf(f, all, wanted) {
  const goals = [];
  let count = 0;
  // What is known at some point: values, as { name, type }, and facts, as { fact }. They stay separate kinds of
  // object, because a learner's fact may be any text, also one that looks like a value.
  const known = (state, ...facts) => ({ ...state, facts: [...state.facts, ...facts.map((fact) => ({ fact }))] });
  const introduce = (state, name, type) => ({ ...state, facts: [...state.facts, { name, type }] });
  const bind = (state, name, type, ...facts) => ({ ...known(introduce(state, name, mathType(type)), range(name, type), ...facts), names: new Map([...state.names, [name, type]]) });
  const fresh = (what) => `${what}-${++count}`;
  const goal = (state, line, label, claim) => goals.push({ fn: f.name, line, label, claim, facts: state.facts });
  const same = (a, b, line) => {
    if (a && b && a.name !== b.name) throw new CodeError(`These two numbers have different types: \`${a.name}\` and \`${b.name}\`.`, line);
    return a ?? b;
  };
  // The type of an item remembers where the item came from. What is worked out from it doesn't.
  const plain = (type) => type && { name: type.name };
  const number = (v, line) => { if (v.type?.slice) throw new CodeError('This is a slice, and a number is needed here.', line); return v; };

  /** Works out a value, and passes it to `then` once for each path that leads there. `want` is the type that is expected. */
  function value(e, state, want, then) {
    const { line } = e;
    switch (e.kind) {
      case 'number': {
        const max = (want ?? e.type) && { u8: 255n, u16: 65535n, u32: 4294967295n, u64: 18446744073709551615n, usize: 4294967295n }[(want ?? e.type).name];
        same(e.type, want, line);
        if (max && BigInt(e.value) > max) throw new CodeError(`\`${e.value}\` doesn't fit in \`${(want ?? e.type).name}\`.`, line);
        return then({ term: e.value, type: plain(want ?? e.type) }, state);
      }
      case 'name': {
        const type = state.names.get(e.name);
        if (!type) throw new CodeError(`There is no variable called \`${e.name}\` here.`, line);
        return then({ term: e.name, type }, state);
      }
      case 'len': return value(e.of, state, null, (of, s) => {
        if (!of.type?.slice) throw new CodeError('Only a slice has a length here.', line);
        return then({ term: `length ${of.term}.now`, type: { name: 'usize' } }, s);
      });
      case 'index': return value(e.of, state, null, (of, s) => {
        if (!of.type?.slice) throw new CodeError('Only a slice can be indexed here.', line);
        return value(e.index, s, { name: 'usize' }, (index, s2) => {
          same(index.type, { name: 'usize' }, line);
          goal(s2, line, 'The index is in bounds', `${index.term} < length ${of.term}.now`);
          const item = fresh('item');
          const type = { name: of.type.of, item: { of: of.term, index: index.term } };
          return then({ term: item, type }, bind(known(s2, `${index.term} < length ${of.term}.now`), item, type));
        });
      });
      case 'binary': {
        if (!NAMES[e.op]) throw new CodeError('This page only supports comparisons as the test of an `if`.', line);
        // A literal takes the type of the other side.
        const type = plain(want ?? guess(e.left, state) ?? guess(e.right, state) ?? { name: 'i32' });
        if (type.name === 'i32') throw new CodeError('This page needs the type of this number. Give the `let` a type, such as `let n: u8 = ...`.', line);
        return value(e.left, state, type, (a, s) => value(e.right, s, type, (b, s2) => {
          number(a, line); number(b, line);
          same(same(a.type, b.type, line), type, line);
          const [x, y] = [wrap(a.term), wrap(b.term)];
          const term = `${x} ${e.op} ${y}`;
          const limit = LIMITS[type.name];
          const fact = e.op === '-' ? `${y} ≤ ${x}` : '/%'.includes(e.op) ? `0 < ${y}` : `${term} < ${limit}`;
          const label = e.op === '-' ? "The subtraction doesn't go below zero" : '/%'.includes(e.op) ? 'The divisor is not zero' : `The ${e.op === '+' ? 'sum' : 'product'} fits in ${type.name}`;
          if (!(e.right.kind === 'number' && '/%'.includes(e.op) && e.right.value !== '0')) goal(s2, line, label, fact); // `n / 2` needs no thought
          return then({ term, type }, known(s2, fact));
        }));
      }
      case 'call': {
        const g = all.get(e.name);
        if (!g) throw new CodeError(`There is no function called \`${e.name}\` here.`, line);
        if (g.line >= f.line) throw new CodeError(g === f ? "This page doesn't support functions that call themselves." : `Move \`${e.name}\` above \`${f.name}\`. This page reads functions from top to bottom.`, line);
        if (g.params.length !== e.args.length) throw new CodeError(`\`${e.name}\` takes ${g.params.length} value${g.params.length === 1 ? '' : 's'}, not ${e.args.length}.`, line);
        const next = (k, args, s) => {
          if (k < e.args.length) {
            return value(e.args[k], s, g.params[k].type.slice ? null : g.params[k].type, (v, s2) => {
              if (Boolean(v.type?.slice) !== Boolean(g.params[k].type.slice)) throw new CodeError(`The value for \`${g.params[k].name}\` has the wrong type.`, line);
              if (!v.type?.slice) same(v.type, g.params[k].type, line);
              return next(k + 1, [...args, wrap(v.term)], s2);
            });
          }
          if (f.total && !g.total) throw new CodeError(`\`${f.name}\` is \`#[total]\`, so it can only call functions that are \`#[total]\` too.`, line);
          const given = ['usize-limit', ...args].join(' ');
          if (g.requires.length) goal(s, line, `What \`${g.name}\` requires`, `${g.name}-requires ${given}`);
          const result = fresh(`${g.name}-result`);
          return then({ term: result, type: g.returns }, bind(s, result, g.returns, ...(g.ensures.length ? [`${g.name}-ensures ${given} ${result}`] : [])));
        };
        return next(0, [], state);
      }
      case 'if':
        if (!e.no) throw new CodeError('This `if` gives a value, so it needs an `else`.', line);
        return test(e.test, state, (s) => body(e.yes, s, want, then), (s) => body(e.no, s, want, then));
      default: throw new CodeError('This page only supports comparisons as the test of an `if`.', line);
    }
  }
  /** The type of a value, if it is plain to see. */
  function guess(e, state) {
    if (e.kind === 'number') return e.type;
    if (e.kind === 'name') return state.names.get(e.name) ?? null;
    if (e.kind === 'len') return { name: 'usize' };
    if (e.kind === 'call') return all.get(e.name)?.returns ?? null;
    if (e.kind === 'index') { const of = guess(e.of, state); return of?.slice ? { name: of.of } : null; }
    if (e.kind === 'binary') return guess(e.left, state) ?? guess(e.right, state);
    return null;
  }
  function test(e, state, yes, no) {
    if (e.kind === 'not') { test(e.of, state, no, yes); return; }
    if (e.kind === 'binary' && e.op === '&&') { test(e.left, state, (s) => test(e.right, s, yes, no), no); return; }
    if (e.kind === 'binary' && e.op === '||') { test(e.left, state, yes, (s) => test(e.right, s, yes, no)); return; }
    if (e.kind !== 'binary' || !COMPARE[e.op]) throw new CodeError('The test of an `if` has to be a comparison here, such as `a < b`.', e.line);
    const type = guess(e.left, state) ?? guess(e.right, state) ?? { name: 'u64' };
    value(e.left, state, type, (a, s) => value(e.right, s, type, (b, s2) => {
      number(a, e.line); number(b, e.line);
      same(a.type, b.type, e.line);
      const [is, isNot] = COMPARE[e.op];
      yes(known(s2, is(wrap(a.term), wrap(b.term))));
      no(known(s2, isNot(wrap(a.term), wrap(b.term))));
    }));
  }
  function finish(v, state, line) {
    if (v.type?.slice) throw new CodeError('This function has to return a number.', line);
    same(v.type, f.returns, line);
    for (const { label, at } of wanted) {
      const item = v.type.item;
      // Leave out that the index is in bounds: if that is wrong, everything would follow from it.
      const facts = state.facts.filter((k) => !item || k.fact !== `${item.index} < length ${item.of}.now`);
      goal({ ...state, facts }, line, label, item ? `${item.index} ≡ ${at(item.of)}` : 'zero ≡ suc zero');
      goals.at(-1).extra = true;
    }
    if (!f.ensures.length) return;
    goal(known(introduce(state, 'result', 'ℕ'), `result ≡ ${v.term}`), line, 'Keeps its promise', `${f.name}-ensures ${['usize-limit', ...f.params.map((p) => p.name), 'result'].join(' ')}`);
  }
  /** Runs a block. `then` gets its value, once for each path that reaches the end. */
  function body(b, state, want, then) {
    const outer = state.names;
    const step = (k, s) => {
      const it = b.steps[k];
      if (!it) {
        if (!b.value) throw new CodeError('This block has to end with a value, or a `return`.', b.line);
        value(b.value, s, want, (v, s2) => then(v, { ...s2, names: outer }));
      } else if (it.kind === 'let') {
        if (s.used.has(it.name)) throw new CodeError(`The name \`${it.name}\` is already used. Choose another one, so that proofs can tell them apart.`, it.line);
        value(it.value, s, it.type, (v, s2) => {
          const type = same(it.type, v.type, it.line);
          if (!type) throw new CodeError(`Give \`${it.name}\` the type of the numbers that you use it with, such as \`let ${it.name}: ${f.returns.name} = ...\`.`, it.line);
          if (type.slice) throw new CodeError("This page doesn't support a `let` for a slice.", it.line);
          step(k + 1, bind({ ...s2, used: new Set([...s2.used, it.name]) }, it.name, { ...type, item: v.type?.item }, `${it.name} ≡ ${v.term}`));
        });
      } else if (it.kind === 'prove') {
        goal(s, it.line, 'Your `prove!` fact', it.fact);
        goals.at(-1).own = true;
        step(k + 1, known(s, it.fact));
      } else if (it.kind === 'return') value(it.value, s, f.returns, (v, s2) => finish(v, s2, it.line));
      else {
        const ends = (part) => part.steps.at(-1)?.kind === 'return' && !part.value;
        if (!ends(it.yes) || (it.no && !ends(it.no))) throw new CodeError('An `if` in the middle of a function has to end with a `return` here. If it gives the result, make it the last thing in the block.', it.line);
        test(it.test, s, (s2) => body(it.yes, s2, want, then), (s2) => (it.no ? body(it.no, s2, want, then) : step(k + 1, s2)));
      }
    };
    step(0, state);
  }

  let state = known(introduce({ facts: [], names: new Map(), used: new Set(f.params.map((p) => p.name)) }, 'usize-limit', 'ℕ'), '4294967296 ≤ usize-limit');
  for (const p of f.params) state = bind(state, p.name, p.type);
  if (f.requires.length) state = known(state, `${f.name}-requires ${['usize-limit', ...f.params.map((p) => p.name)].join(' ')}`);
  body(f.body, state, f.returns, (v, s) => finish(v, s, f.body.value?.line ?? f.line));
  return goals;
}

/**
 * The AnTT file for some Rattle code. `extra` are the lesson's own checks: { label, claim }.
 * `wanted` says which item of its slice a function has to return: { name, label, at }, where `at` gives the index.
 * `parts` says what each declaration stands for, by its name.
 */
export function translate(code, extra = [], wanted = []) {
  const functions = parse(code);
  const all = new Map(functions.map((f) => [f.name, f]));
  let text = PRELUDE;
  const parts = new Map();
  for (const f of functions) {
    const params = f.params.map((p) => p.name);
    for (const [kind, more] of [['requires', []], ['ensures', ['result']]]) {
      if (!f[kind].length) continue;
      const name = `${f.name}-${kind}`;
      const names = ['usize-limit', ...params, ...more];
      const types = ['ℕ', ...f.params.map((p) => mathType(p.type)), ...more.map(() => 'ℕ')];
      text += `\nabbrev ${name} : ${types.map((t) => `${t} → `).join('')}Type 0\n${name} ${names.join(' ')} = ${f[kind].map((c) => `(${c.text})`).join(' × ')}\n`;
      parts.set(name, { contract: kind, fn: f.name, line: f[kind][0].line });
    }
    goalsOf(f, all, wanted.filter((w) => w.name === f.name)).forEach((g, k) => {
      const name = `${f.name}-goal-${k + 1}`;
      const names = g.facts.map((f, i) => f.name ?? `known-${i + 1}`);
      const binders = g.facts.map((f, i) => (f.name ? `(${f.name} : ${f.type})` : `(${names[i]} : (${f.fact}))`));
      text += `\n${name} : ${binders.join(' ')} → (${g.claim})\n${name} ${names.join(' ')} = ${TACTIC}\n`;
      parts.set(name, g);
    });
  }
  extra.forEach((c, k) => {
    const name = `lesson-check-${k + 1}`;
    text += `\n${name} : ${c.claim}\n${name} = ${c.proof ?? TACTIC}\n`;
    parts.set(name, { ...c, extra: true });
  });
  return { text, parts, functions };
}
