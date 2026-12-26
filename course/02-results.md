# Saying what comes back
A type says that you get a `u8`. A contract can say which one.

## ensures | Promising a result
`requires` is what a function asks for. `ensures` is what it gives back, and here the **function** has to keep the promise:

```rattle
pub fn next(n: u8) -> u8
    requires { n < 255 }
    ensures { result ≡ n + 1 }
{
    n + 1
}
```

Inside `ensures`, the name `result` stands for the returned value. `≡` means "equals". It has three lines, so that nobody confuses it with the `=` and `==` of code.

This looks like saying the same thing twice. For one line of code it is. But the promise says **what** comes back, and the body says **how**. You can make the body faster or longer later, and Rattle checks that the promise still holds.

### Task
- Add an `ensures` to `double` which says exactly what it returns
- `requires` comes first, then `ensures`

### Require
double.signature+body => Leaves the types and the body of `double` as they were

### Hint
`ensures { result ≡ n + n }`. You may also write `2 * n`.

## a-weak-promise | A promise can be true and useless
This function promises to return the larger of two numbers. Or does it?

```rattle
pub fn larger(x: u8, y: u8) -> u8
    ensures { x ≤ result }
{
    255
}
```

255 is at least `x`, so the promise is kept, and Rattle has nothing to complain about. **Rattle proves what you wrote, not what you meant.** Choosing good promises is your part of the work.

You'll need one more symbol. `⊎` means **or**:

```rattle
ensures { result ≡ 0 ⊎ result ≡ 1 }
```

### Task
- The body of `larger` is right, but its promise is weak. Make it promise three things:
- The result is at least `x`
- The result is at least `y`
- The result is one of the two numbers

### Require
larger.signature+body => Leaves the types and the body of `larger` as they were
larger.requires => Works for all numbers, so it has no `requires`

### Hint
Join the three with `×`, and put the last one in round brackets: `x ≤ result × y ≤ result × (result ≡ x ⊎ result ≡ y)`.

## find-the-bug | Let the proof find the bug
In Rust, you test a function with a few values, and hope that you picked the right ones. A proof covers **all** of them. If one breaks the promise, you're told which.

`→` in a contract means **if ... then**. This one says that small numbers come back unchanged:

```rattle
ensures { n < 10 → result ≡ n }
```

`clamp` keeps a volume between two limits. The last part of its promise says that a volume which is already fine isn't changed.

### Task
- Press **Check**. Work through the numbers by hand, and see what `clamp` does with them
- The contract is right, and the code isn't. Fix the code

### Require
clamp.contract => Leaves the `requires` and `ensures` as they were

### Hint
Look at the second test. When should the volume be lowered to `high`?

## Recap
- `ensures { ... }` says what a function gives back, and `result` is the returned value
- `≡` means "equals", `⊎` means "or", and `→` means "if ... then"
- Rattle proves exactly what you wrote, so a weak promise can hide a bug
- When a promise is broken, look at the numbers that break it

## Quiz
? Which function keeps `ensures { result ≤ 10 }`?
(x) One that always returns 0
( ) One that returns its argument, a `u8`
( ) One that always returns 11
= 0 is at most 10. If that isn't what you meant, the promise is too weak.
? A proof fails and shows `volume = 7`. What does that tell you?
( ) 7 is the only value that goes wrong
(x) 7 is one value that goes wrong
( ) 7 is the right answer
= It's an example. There may be many others, and a fix has to handle all of them.
? What does `n < 10 → result ≡ n` promise when `n` is 50?
( ) That the result is 50
( ) That the result isn't 50
(x) Nothing
= It only speaks about numbers below 10.
