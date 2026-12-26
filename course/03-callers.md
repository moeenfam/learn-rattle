# Working with contracts
What a caller knows, what it doesn't, and how to help a proof along.

## test-first | An if can prove it
Inside a branch, Rattle knows that the test was true. So an ordinary `if` can give you the fact that a call needs:

```rattle
if n < 255 {
    next(n)
} else {
    n
}
```

In the first branch `n < 255` is known, which is exactly what `next` requires. In the `else` branch, Rattle knows that `n` is 255 or more.

So you have two choices when something could go wrong. Pass the problem on to your callers with `requires`, or handle it yourself with an `if`.

In code you still write `<=`, as in Rust. The `≤` is only for contracts.

### Task
- `move_robot` has to work for **every** level and cost, so don't add a `requires` to it
- If there is enough charge, use it. If not, return the level unchanged. The `ensures` says exactly that, so leave it as it is

### Require
move_robot.contract => Leaves the contract of `move_robot` as it was, with no `requires`
move_robot: use_charge\( => Still calls `use_charge`

### Hint
Put `use_charge(level, cost)` inside `if cost <= level { ... } else { level }`.

## only-the-contract | Callers only see the contract
Rust looks at a function's signature when it checks a call, never at its body. Rattle does the same with contracts: a caller knows what `ensures` says, and **nothing more**.

That may be surprising at first. You can see that half of a `u8` is at most 127, so two halves always fit in a `u8`. But `half` never says so.

There is a good reason for it. The author of `half` can change its body, and as long as the contract stays the same, no caller breaks.

### Task
- Press **Check**, and look at what Rattle thinks `half` might return
- Give `half` a promise which makes the sum in `mix` safe. Don't change `mix`

### Require
mix.contract => Adds no contract to `mix`
mix.body => Leaves the body of `mix` as it was
half.signature+body => Leaves the types and the body of `half` as they were

### Hint
`ensures { result ≡ n / 2 }` says everything. `ensures { result ≤ 127 }` is also enough here.

## the-middle | A famous bug
Binary search looks at the middle of a range, then at the middle of one half, and so on. For years, well-known libraries worked out the middle like this:

```rust
let middle = (low + high) / 2;
```

It's wrong. When both numbers are large, `low + high` doesn't fit, although the middle itself does. (A contract may say `(low + high) / 2`, because in maths every sum fits.) Tests rarely try numbers that large. A proof always does.

For longer code, you can state a fact halfway and have it proved there. Everything after it can use the fact:

```rattle
let gap = high - low;
prove! { 0 < gap };
```

`prove!` never runs. It helps you find out where your thinking goes wrong, and sometimes it helps the proof too.

### Task
- Work out the middle without a sum that can overflow. Leave the contract as it is
- State one fact about your own steps with `prove!`

### Require
halfway.contract => Leaves the `requires` and `ensures` as they were
halfway: prove!\s*\{ => Uses `prove!`

### Hint
Start at `low` and add half of the distance: `let gap = high - low;`, and then `low + gap / 2`. A useful fact is `gap / 2 < gap`.

## slices | Indexing without a bounds check
`items[i]` never checks its index in Rattle, so there is no panic and no cost. You prove that `i` is in bounds.

In a contract, a slice is a list, and `length` gives its length. A reference is something that points to a value, so you write `items.now` for the value it points to now:

```rattle
pub fn first(items: &[u8]) -> u8
    requires { 0 < length items.now }
{
    items[0]
}
```

Notice that `length items.now` has no brackets around `items.now`. In maths, a function and its argument just stand next to each other.

### Task
- Fix the index, so that it's the last reading
- Press **Check** again. There is one kind of slice that still goes wrong. Rule it out with a `requires`

### Hint
The last index is `readings.len() - 1`. An empty slice has no last reading, so ask for `0 < length readings.now`.

## Recap
- In each branch of an `if`, the test is a known fact
- A caller sees only the contract, never the body
- `prove! { ... }` states a fact in the middle of the code. It's proved once, and never runs
- In a contract, `items.now` is the value behind a `&`, and `length items.now` is its length

## Quiz
? `parse` returns 5 in its body, but has no `ensures`. What may a caller assume about the result?
( ) That it's 5
(x) Only what the type says
( ) That it's 0
= The body is private to the function. A promise has to be written down.
? When does `prove! { a < b }` run?
( ) Each time the line is reached
( ) Only in debug builds
(x) Never
= It's proved while building, and leaves nothing in the program.
? You call a function with `requires { 0 < n }`, and your `n` comes from a user. What can you do?
(x) Test it with an `if` first
( ) Nothing, Rattle can't handle input
( ) Promise that users never type 0
= In the branch where the test is true, the fact is known.
