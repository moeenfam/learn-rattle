// The buttons above the editor, for the signs that most keyboards don't have.
const SYMBOLS = [['≡', 'equals'], ['≤', 'at most'], ['×', 'and'], ['⊎', 'or'], ['→', 'if, then'], ['≢', 'not equal'], ['ℕ', 'whole numbers']];

export function symbolButtons({ insert }) {
  const bar = document.createElement('div');
  bar.className = 'symbols';
  bar.role = 'group';
  bar.ariaLabel = 'Insert a symbol';
  bar.innerHTML = SYMBOLS.map(([s, name]) => `<button type="button" data-symbol="${s}" title="${name}" aria-label="${s}, ${name}">${s}<span aria-hidden="true">${name}</span></button>`).join('');
  // The text field keeps the focus, so the symbol lands where the learner was typing.
  bar.addEventListener('mousedown', (e) => e.preventDefault());
  bar.addEventListener('click', (e) => {
    const symbol = e.target.closest('button')?.dataset.symbol;
    if (symbol) insert(symbol);
  });
  return bar;
}
