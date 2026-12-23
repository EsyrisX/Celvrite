# Celvrite demo

This document shows everything Celvrite can display. Open it in **source mode** (the
Markdown itself) and in **formatted mode** (press Ctrl+E): switching modes without
editing never changes a single byte of the file.

## Text

Paragraphs can contain **bold**, *italic*, ***both***, ~~strikethrough~~ and
`inline code`. A line can end with a backslash\
to force a line break.

Links can point to a [web page](https://example.com "Example"), to an
[anchor in this document](#tables) or to <https://example.org>.

> A quotation can span several lines
> and contain *formatting* too.
>
> > Quotations can be nested.

***

## Lists

- Bulleted lists
- with several items
  - and nested items
    - on several levels

1. Numbered lists
2. keep their numbers
3. in order

- [x] Task lists
- [ ] with check boxes
- [ ] that you can tick in formatted mode

## Tables

| Feature       | Source mode |     Formatted mode |
| :------------ | :---------: | -----------------: |
| Edit Markdown |     Yes     | Through formatting |
| Align columns |     Yes     |                Yes |
| Rows, columns |  By typing  |       With buttons |

## Code

```javascript
// Syntax highlighting for about thirty languages.
function greet(name) {
  return `Hello, ${name}!`;
}
```

```python
def fibonacci(n: int) -> list[int]:
    values = [0, 1]
    while len(values) < n:
        values.append(values[-1] + values[-2])
    return values[:n]
```

```rust
fn main() {
    let words = ["light", "fast", "faithful"];
    println!("Celvrite is {}", words.join(", "));
}
```

## Formulas

Inline formulas sit in the text, like $e^{i\pi} + 1 = 0$ or $\sqrt{a^2 + b^2}$.

Block formulas get their own line:

$$
\int_{0}^{\infty} e^{-x^2} \, dx = \frac{\sqrt{\pi}}{2}
$$

## Diagrams

```mermaid
flowchart LR
    A[Write Markdown] --> B{Formatted mode?}
    B -- Yes --> C[See the result]
    B -- No --> D[Edit the source]
    C --> E[Save]
    D --> E
```

## Images

Local images are shown in formatted mode when the document is saved; remote images
are never loaded.

![Hills under a sun](images/landscape.svg)

## Footnotes

Footnotes are kept as they are[^1], even with several paragraphs[^long].

[^1]: A short footnote.

[^long]: A longer footnote.

    With a second paragraph.
