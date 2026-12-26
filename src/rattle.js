// Reads a small part of Rattle: functions over numbers and slices, with contracts.
// It gives a tree that goals.js turns into proof goals. Anything else is refused with a plain message.

export class CodeError extends Error {
  constructor(message, line) { super(message); this.line = line; }
}
export const LIMITS = { u8: '256', u16: '65536', u32: '4294967296', u64: '18446744073709551616', usize: 'usize-limit' };
const TOKEN = /(?<space>\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<number>\d[\d_]*(?:u8|u16|u32|u64|usize)?)|(?<word>[A-Za-z_]\w*(?:!(?!=))?)|(?<op>->|&&|\|\||[=!<>+\-*/%]=|\.\.|[-+*/%<>=!&(){}[\],;:.#])/gy;

const INSTEAD = { '==': '`≡` for "equals"', '<=': '`≤` for "at most"', '>=': '`≥` for "at least"', '!=': '`≢` for "not equal"', '&&': '`×` for "and"', '||': '`⊎` for "or"', '->': '`→` for "if ... then"', '=>': '`→` for "if ... then"' };
/** Catches the usual slips in a contract, which AnTT would explain in its own terms. */
function checkMath(text, line) {
  const [slip] = text.match(/==|<=|>=|!=|&&|\|\||->|=>/) ?? [];
  if (slip) throw new CodeError(`\`${slip}\` belongs in code. In a contract, write ${INSTEAD[slip]}.`, line);
  const [tight] = text.match(/[\w)][-+*/%<>≤≥≡≢×⊎→]|[-+*/%<>≤≥≡≢×⊎→][\w(]/) ?? [];
  if (tight) throw new CodeError(`In a contract, put a space on both sides of \`${tight.replace(/[\w()]/g, '')}\`.`, line);
  if (/(?<!length \(*)\b\w+\.now\b/.test(text)) throw new CodeError('On this page, a contract can only use the length of a slice. For example, `0 < length items.now` says that it isn\'t empty.', line);
  if (/=/.test(text)) throw new CodeError('In a contract, write `≡` for "equals", not `=`.', line);
  let depth = 0;
  for (const c of text) { depth += { '(': 1, ')': -1 }[c] ?? 0; if (depth < 0) break; }
  if (depth) throw new CodeError("The round brackets here don't match.", line);
}
// Words that mean something else in a contract.
const TAKEN = new Set(('result length now suc zero inl inr refl tt from use where data record module mod package open elim axiom abbrev unfold unfolding unfoldable '
  + 'ruleset mutual infix infixl infixr coe fcoe tcoe com hcom deriving let in do if then else with ghost omega grind grind_qf first_of search simp rw cc').split(' '));

/** Tokens, each { kind, text, at, line }. The text of a contract is kept whole, as { kind: 'math' }. */
function read(code) {
  const tokens = [];
  const lineAt = (i) => code.slice(0, i).split('\n').length;
  let at = 0;
  while (at < code.length) {
    if (code.startsWith('/*', at) && !code.includes('*/', at + 2)) throw new CodeError('This comment is never closed. End it with `*/`.', lineAt(at));
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(code);
    if (!m && code[at] === '`') throw new CodeError("This page can't read a backtick here. Remove it.", lineAt(at));
    if (!m) throw new CodeError(`This page can't read \`${String.fromCodePoint(code.codePointAt(at))}\` here. Symbols such as \`≡\` belong inside \`requires { }\` or \`ensures { }\`.`, lineAt(at));
    const kind = Object.keys(m.groups).find((k) => m.groups[k] !== undefined);
    at = TOKEN.lastIndex;
    if (kind === 'space') continue;
    tokens.push({ kind, text: m[0], at: m.index, line: lineAt(m.index) });
    if (!['requires', 'ensures', 'prove!'].includes(m[0])) continue;
    const open = code.slice(at).match(/^\s*\{/);
    if (!open) throw new CodeError(`Write the ${m[0] === 'prove!' ? 'fact' : 'promise'} in braces: \`${m[0]} { ... }\`.`, lineAt(at));
    const from = at + open[0].length;
    let depth = 1;
    let to = from;
    for (; to < code.length && depth; to++) depth += { '{': 1, '}': -1 }[code[to]] ?? 0;
    if (depth) throw new CodeError(`The \`{\` after \`${m[0]}\` is never closed.`, lineAt(from));
    const text = code.slice(from, to - 1).replace(/\/\*[\s\S]*?\*\/|(--|\/\/)[^\n]*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) throw new CodeError(`The braces after \`${m[0]}\` are empty. Write a fact between them.`, lineAt(from));
    const line = lineAt(from + code.slice(from, to).search(/\S/));
    checkMath(text, line);
    tokens.push({ kind: 'math', text, at: from, line });
    at = to;
  }
  tokens.push({ kind: 'end', text: 'the end of the code', at: code.length, line: lineAt(code.trimEnd().length) });
  return tokens;
}

export const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');

const LEVELS = [['||'], ['&&'], ['==', '!=', '<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];

export function parse(code) {
  const tokens = read(code);
  let i = 0;
  const peek = (text) => tokens[i].text === text && tokens[i].kind !== 'math';
  const fail = (message, token = tokens[i]) => { throw new CodeError(message, token.line); };
  const eat = (text) => { if (peek(text)) return tokens[i++]; return null; };
  const need = (text) => eat(text) ?? fail(`Expected \`${text}\`, but found \`${tokens[i].text}\`.`);
  /** A name that the learner gives to something. */
  const newName = () => {
    const t = name();
    if (TAKEN.has(t.text) || t.text.startsWith('_')) fail(`Choose another name than \`${t.text}\`. Contracts on this page can't use it.`, t);
    return t;
  };
  const name = () => (tokens[i].kind === 'word' && !tokens[i].text.endsWith('!') ? tokens[i++] : fail(`Expected a name, but found \`${tokens[i].text}\`.`));

  function type() {
    const start = tokens[i];
    if (eat('&')) {
      if (peek('mut')) fail("This page doesn't support `&mut` yet. Use a value or a `&` slice.");
      if (!eat('[')) fail('The only references this page supports are slices, such as `&[u8]`.');
      const of = type();
      need(']');
      return { slice: true, of: of.name };
    }
    const { text } = name();
    if (!LIMITS[text]) fail(`This page supports the types ${Object.keys(LIMITS).map((t) => `\`${t}\``).join(', ')} and slices of them, not \`${text}\`.`, start);
    return { name: text };
  }

  function primary() {
    const t = tokens[i];
    if (t.kind === 'number') { i++; const [, digits, suffix] = t.text.match(/^([\d_]+)(\w*)$/); return { kind: 'number', value: digits.replaceAll('_', '').replace(/^0+(?=\d)/, ''), type: suffix ? { name: suffix } : null, line: t.line }; }
    if (eat('(')) { const e = expression(); need(')'); return e; }
    if (eat('!')) return { kind: 'not', of: postfix(), line: t.line };
    if (peek('if')) return conditional();
    if (t.kind === 'word') {
      if (t.text.endsWith('!')) fail(`This page doesn't run \`${t.text}\`. It proves things about functions instead.`);
      if (['while', 'for', 'loop', 'match', 'unsafe'].includes(t.text)) fail(`This page doesn't support \`${t.text}\` yet.`);
      i++;
      if (!eat('(')) return { kind: 'name', name: t.text, line: t.line };
      const args = [];
      while (!peek(')')) { args.push(expression()); if (!eat(',')) break; }
      need(')');
      return { kind: 'call', name: t.text, args, line: t.line };
    }
    return fail(`Expected a value, but found \`${t.text}\`.`);
  }
  function postfix() {
    let e = primary();
    for (;;) {
      const { line } = tokens[i];
      if (eat('[')) { const index = expression(); need(']'); e = { kind: 'index', of: e, index, line }; }
      else if (eat('.')) {
        const method = name();
        if (method.text !== 'len') fail(`This page only supports \`.len()\`, not \`.${method.text}\`.`, method);
        need('('); need(')');
        e = { kind: 'len', of: e, line };
      } else return e;
    }
  }
  function expression(level = 0) {
    if (level === LEVELS.length) {
      const e = postfix();
      if (peek('as')) fail("This page doesn't support `as` yet.");
      return e;
    }
    let left = expression(level + 1);
    while (LEVELS[level].includes(tokens[i].text)) {
      const op = tokens[i++];
      left = { kind: 'binary', op: op.text, left, right: expression(level + 1), line: op.line };
      if (level === 2 && LEVELS[2].includes(tokens[i].text)) fail('Comparisons can\'t be chained. Join two of them with `&&`.');
    }
    return left;
  }
  function conditional() {
    const { line } = need('if');
    const test = expression();
    const yes = block();
    const no = eat('else') ? (peek('if') ? { steps: [], value: conditional(), line } : block()) : null;
    return { kind: 'if', test, yes, no, line };
  }
  function block() {
    const { line } = need('{');
    const steps = [];
    let value = null;
    while (!peek('}')) {
      const t = tokens[i];
      if (t.kind === 'end') fail('A `{` is never closed.', { line });
      if (eat('let')) {
        if (peek('mut')) fail("This page doesn't support `let mut` yet.");
        const { text } = newName();
        const given = eat(':') ? type() : null;
        need('=');
        steps.push({ kind: 'let', name: text, type: given, value: expression(), line: t.line });
        need(';');
      } else if (eat('prove!')) { steps.push({ kind: 'prove', fact: tokens[i].text, line: tokens[i++].line }); eat(';'); }
      else if (eat('return')) { steps.push({ kind: 'return', value: expression(), line: t.line }); eat(';'); if (!peek('}') && tokens[i].kind !== 'end') fail('Nothing after a `return` is reached. Remove it.'); }
      else {
        const e = expression();
        if (e.kind === 'if' && !peek('}')) { eat(';'); steps.push({ ...e, kind: 'when' }); continue; }
        if (eat(';')) fail('This value is thrown away. Remove the `;` to return it.', e);
        if (tokens[i].kind === 'end') fail('A `{` is never closed.', { line });
        if (!peek('}')) fail(`Expected \`;\` or \`}\`, but found \`${tokens[i].text}\`.`);
        value = e;
      }
    }
    need('}');
    return { steps, value, line };
  }

  const words = (from, to) => tokens.slice(from, to).map((t) => t.text).join(' ');
  const functions = [];
  while (tokens[i].kind !== 'end') {
    let total = false;
    while (eat('#')) {
      need('[');
      const mark = name();
      if (mark.text !== 'total') fail(`This page only supports the mark \`#[total]\`, not \`#[${mark.text}]\`.`, mark);
      total = true;
      need(']');
    }
    eat('pub');
    if (!peek('fn')) fail(`Expected a function, but found \`${tokens[i].text}\`.`);
    const start = i;
    const { line } = need('fn');
    const { text } = newName();
    if (functions.some((f) => f.name === text)) fail(`There are two functions called \`${text}\`.`, { line });
    const head = i;
    need('(');
    const params = [];
    while (!peek(')')) {
      const p = newName();
      if (params.some((q) => q.name === p.text)) fail(`Two parameters are called \`${p.text}\`.`, p);
      need(':');
      params.push({ name: p.text, type: type() });
      if (!eat(',')) break;
    }
    need(')');
    need('->');
    const returns = type();
    if (returns.slice) fail("This page doesn't support returning a slice.");
    const f = { name: text, params, returns, total, line, requires: [], ensures: [], signature: words(head, i).replace(' , )', ' )') };
    while (peek('requires') || peek('ensures')) { const kind = tokens[i++].text; f[kind].push(tokens[i++]); }
    const from = i;
    f.body = block();
    // For the lessons' rules: the body as plain words, and the whole function as it was written.
    f.words = words(from, i);
    f.source = withoutComments(code.slice(tokens[start].at, tokens[i - 1].at + 1));
    functions.push(f);
  }
  if (!functions.length) throw new CodeError('Write a function first.', 1);
  return functions;
}
