# Your first proofs
So far, the default tactic found your proofs. Here you look inside, and write a few yourself.

## facts-are-types | A fact is a type
Contracts are written in **AnTT**, a second language that comes with Rattle. Proofs are written in it too. It has one big idea, and as a Rust developer you already know half of it:

- `5` is a value of the type `u8`
- A **proof** is a value of the type that states the fact

So `0 < 3` is a type, and anything that has this type is a proof of it. This is why checking a proof is just checking types.

Here is a small theorem. It has a type after the `:`, and a value after the `=`, like a function:

```antt
bigger : (n : ℕ) → n < n + 1
bigger n = omega
```

Read the type as "for each number `n`, `n` is less than `n + 1`". `ℕ` is the type of whole numbers from 0 up. `bigger` takes a number, and returns a proof about it.

`omega` is a **tactic**: it finds a proof by itself. It's good at sums and comparisons of whole numbers.

### Task
- `grows` takes two things: a number, and a proof that the number is above 0
- The `?` marks a proof that is still missing. Replace it

### Hint
This is a comparison of sums, so `omega` can do it.

## a-false-claim | You can't prove what isn't true
In maths, there is nothing below 0, so `0 - 1` is `0`. Rattle's own `-` asks you to prove that this can't happen, but in a contract you have to think of it yourself.

This claim sounds right, and is wrong for one number. No tactic can prove it.

You can add a condition with `→`. A theorem with a condition takes a proof of it as one more argument:

```antt
half_fits : (n : ℕ) → n < 100 → n + n < 200
half_fits n small = omega
```

`small` is just a name for that proof, like the name of a function's parameter. `omega` uses every fact that has a name there.

### Task
- Press **Check** to see the number that breaks the claim
- Add the missing condition to the type, and a name for it before the `=`

### Hint
The claim holds for `0 < n`. Write `(n : ℕ) → 0 < n → n - 1 < n`, and then `shrinks n positive = omega`.

## by-hand | A proof without a tactic
Tactics are useful, but a proof is only a value, so you can write one out.

`×` means "and". A proof of `A × B` is a **pair**: a proof of `A`, and a proof of `B`. It works like a tuple in Rust:

```antt
both : (3 < 5) × (1 < 2)
both = (omega, omega)
```

You take a pair apart with `.0` and `.1`, as in Rust. If `p` is a proof of `A × B`, then `p.0` is a proof of `A`.

### Task
- `both` is a pair of proofs. Build the pair that the claim asks for
- Don't use a tactic this time

### Require
!\b(omega|grind|grind_qf|search|assumption|simp|cc|first_of)\b => Uses no tactic

### Hint
You need the second proof first, and then the first one: `(both.1, both.0)`.

## Recap
- A fact is a type, and a proof is a value of that type
- A theorem is written like a function: conditions are its parameters
- `omega` finds proofs about sums and comparisons
- A proof of `A × B` is a pair

You now know the main idea of Rattle. The full language has more, and these parts will surprise you as a Rust developer:

- **A value can't be forgotten.** A type that you define has to be used up, unless you give it `#[derive(Drop)]`
- **A panic ends the program at once.** There is no unwinding, and destructors don't run
- **To prove something about a loop, you give it an invariant**, a fact that holds each time round
- **Unsafe code is proved too**, which takes much more work

To go on, read [the official guide](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md). To build Rattle itself, you need Linux on an x86-64 processor.

## Quiz
? What is a proof in AnTT?
( ) A test that has passed
(x) A value whose type is the fact
( ) A comment for the reader
= If a value has the type, then the fact is proved.
? `rule : (n : ℕ) → 5 < n → 3 < n`. What does `rule` take?
( ) Only a number
(x) A number, and a proof that it's above 5
( ) Two numbers
= A condition is a parameter too. Its value is a proof.
? `omega` refuses to prove a claim and shows `n = 0`. What should you do?
( ) Try another tactic
(x) Change the claim, because it's false for 0
( ) Add an `if`
= No tactic can prove something that isn't true.
