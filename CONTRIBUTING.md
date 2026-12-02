# Working on OpScript

Use Node.js 24. The first slice uses native TypeScript stripping and has no dependencies.

```sh
node src/cli.ts run examples/arithmetic.ops
node --test
```

The lexer turns source into positioned tokens. The parser builds an expression tree and encodes precedence. The evaluator visits that tree only after the parser has consumed the entire file.

This slice accepts print statements, integer literals, +, *, and grouping. Each statement must end with an explicit semicolon. Line breaks act as whitespace. The CLI reports the first syntax error in English with a source excerpt and does not execute a partially parsed file.
