# Promises instead of crashes
In Rust, a sum that doesn't fit panics or wraps around. In Rattle, you prove that it can't happen.

## no-runtime-checks | Nothing is checked at run time
You know this Rust. In a debug build, `add(200, 100)` panics, because 300 doesn't fit in a `u8`. A release build gives you the wrong number, 44:

```rust
pub fn add(a: u8, b: u8) -> u8 {
    a + b
}
```

Rattle looks almost the same, but it **never checks for overflow while the program runs**. Instead, the code doesn't build until there is a proof that `a + b` always fits.

(This course teaches plain Rattle. There is also a *Rust dialect* for ordinary Rust code, and there a sum that doesn't fit still panics.)

Nobody can prove that here, since callers may pass any two numbers. So you state what the function needs, between its return type and its body:

```rattle
pub fn next(n: u8) -> u8
    requires { n < 255 }
{
    n + 1
}
```

`requires` is a promise that every **caller** has to keep. It's checked when the program is built, and costs nothing when it runs.

The text in the braces is maths, not code. There, numbers have no size limit: `200 + 100` is simply 300. That's why the limit can be written as a plain sum. Always put a space on both sides of a symbol there: `a + b`, not `a+b`.

`#[total]` above a function means that it never panics and always finishes.

### Task
- Press **Check** and read the numbers that break `add`
- Add a `requires` which says that the sum is below 256

### Require
add.signature+body => Leaves the types and the body of `add` as they were

### Hint
Put `requires { a + b < 256 }` on its own line, between `-> u8` and `{`.

## not-too-strict | Ask for no more than you need
A `requires` that asks for too much is safe but annoying: it turns away callers who did nothing wrong.

In maths, `×` means **and**. These two facts both have to hold:

```rattle
requires { low < high × high ≤ 100 }
```

Contracts use maths symbols, such as `≤` for "at most" and `≡` for "equals". You don't need to find them on your keyboard: the buttons above the editor type them for you.

### Task
- `pay` takes a price from a balance. Its promise works, but it refuses almost everybody
- Replace it with the **least** that the subtraction needs. A `u32` can't go below zero

### Require
pay.signature+body => Leaves the types and the body of `pay` as they were

### Hint
Spending the whole balance is fine, so the price may be equal to it: `price ≤ balance`.

## dividing | Someone has to keep the promise
Each operator that can go wrong in Rust asks for a proof in Rattle:

- `a + b` and `a * b`: the result fits in the type
- `a - b`: the result isn't below zero, for unsigned types
- `a / b` and `a % b`: `b` isn't zero
- `items[i]`: `i` is in bounds

When you call a function with a `requires`, proving it becomes **your** job. For plain numbers, a tool can usually do it for you:

```rattle
pub fn tomorrow() -> u8 {
    next(3)
}
```

Here Rattle needs a proof of `3 < 255`. This page always looks for the proof itself. In a project of your own, you ask for that with one line in the file `proofs/Lib.antt`, which sets the **default tactic**:

```antt
pub from Rattle.core.specs.Lemmas.Auto use auto as default_tactic
```

### Task
- Give `average` the promise that its division needs
- Press **Check** again. The mistake has moved to the caller, where it belongs. Fix `weekly_average`

### Require
average.signature+body => Leaves the types and the body of `average` as they were
weekly_average.contract => Adds no contract to `weekly_average`
weekly_average: \{\s*(return\s+)?average\(\s*total\s*,\s*7(u32)?\s*,?\s*\)\s*;?\s*\}$|\{\s*let\s+(\w+)\s*(:\s*u32\s*)?=\s*7(u32)?\s*;\s*average\(\s*total\s*,\s*\3\s*,?\s*\)\s*\}$ => `weekly_average` divides by the days in a week, and does nothing else

### Hint
`average` needs `requires { 0 < days }`. A week has 7 days, not 0.

## Recap
- Plain Rattle doesn't check overflow, division or indexing at run time. It asks for a proof when you build
- `requires { ... }` says what callers have to make sure of
- Inside the braces is maths: numbers have no size limit, `×` means "and", and `≤` means "at most"
- Ask for the least that your code needs
- The default tactic finds most simple proofs for you, once you turn it on

## Quiz
? In a Rattle program that has been proved, what happens at run time when `a + b` doesn't fit in a `u8`?
( ) The program panics
( ) The result wraps around
(x) It can't happen, because it was ruled out when the program was built
= The proof covers every call, so there is nothing left to check.
? Who has to prove a function's `requires`?
(x) Everyone who calls the function
( ) The function itself
( ) Nobody, it's checked at run time
= Inside the function, `requires` is known to be true. The callers make sure of it.
? What does `requires { a < 10 × b < 10 }` say?
( ) `a` times `b` is below 10
(x) `a` and `b` are both below 10
( ) `a` or `b` is below 10
= Between two facts, `×` means "and". For multiplying numbers, write `*`.
