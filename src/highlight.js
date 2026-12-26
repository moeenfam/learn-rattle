// Syntax highlighting for Rattle, Rust and AnTT.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const RUST = new Set(('as break const continue crate else enum fn for if impl in let loop match mod move mut pub ref return '
  + 'self Self static struct trait type unsafe use where while true false requires ensures').split(' '));
const ANTT = new Set('from use record data where abbrev omega grind grind_qf'.split(' '));
const TYPES = new Set('bool char str u8 u16 u32 u64 usize i8 i16 i32 i64 isize'.split(' '));
const TOKEN = /(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(?<note>--[^\n]*)|(?<string>"(?:\\.|[^"\\\n])*")|(?<attr>#\[[^\]\n]*\]?)|(?<number>\b\d[\d_]*(?:u8|u16|u32|u64|usize)?\b)|(?<macro>\b[a-z_]\w*!(?!=))|(?<symbol>[≡≤≥×⊎→≢¬∷?])|(?<word>[A-Za-z_ℕ][\w]*)/gu;

export function highlight(code, language) {
  if (language === 'text') return esc(code);
  const keywords = language === 'antt' ? ANTT : RUST;
  let html = '';
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    let cls = Object.keys(m.groups).find((k) => m.groups[k] !== undefined);
    if (cls === 'note' || cls === 'comment') cls = 'comment';
    else if (cls === 'symbol') cls = 'macro';
    else if (cls === 'word') cls = keywords.has(m[0]) ? 'keyword' : TYPES.has(m[0]) || /^[A-Zℕ]/u.test(m[0]) ? 'type' : code[m.index + m[0].length] === '(' ? 'fn' : null;
    html += esc(code.slice(last, m.index)) + (cls ? `<span class="t-${cls}">${esc(m[0])}</span>` : esc(m[0]));
    last = m.index + m[0].length;
  }
  return html + esc(code.slice(last));
}
