# GyeolScript 0.1 syntax

Run the checked-in example from the repository root with Node.js 24.

```sh
node src/cli.ts run examples/arithmetic.gyeol
```

It prints `7`. A file can contain one or more `print` statements. Each statement prints one number on its own line.

```text
print(1 + 2 * 3);
print((1 + 2) * 3);
```

This prints `7` and then `9`.

## Accepted grammar

```ebnf
program   = statement, { statement }, EOF ;
statement = "print", "(", sum, ")", ";" ;
sum       = product, { "+", product } ;
product   = primary, { "*", primary } ;
primary   = integer | "(", sum, ")" ;
integer   = digit, { digit } ;
```

- Integer literals use ASCII digits `0` through `9`. GyeolScript uses JavaScript `Number` arithmetic and does not guarantee exact results outside the safe-integer range.
- Multiplication binds more tightly than addition. Operators at each precedence level group left to right. Parentheses override that order.
- Spaces, tabs, and line breaks can separate tokens. A line break does not replace a semicolon. Empty and whitespace-only files are rejected.

## Diagnostics

The interpreter parses the entire file before evaluating any statement. In the example below, the missing semicolon on line 2 makes the command exit with status 1 and print nothing to stdout, not even the first result.

```text
print(7);
print(9)
```

The diagnostic goes to stderr and points to line 2, column 9. It includes the source line and a caret. Incorrect CLI arguments and unreadable files are command errors, not source diagnostics.

## Not in this slice

Variables, user-defined functions, comments, strings, additional operators, static type checking, classes, external input validation, JavaScript output, and frontend integration are not part of the 0.1 arithmetic-interpreter scope.
