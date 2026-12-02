# Working on OpScript

Use Node.js 24. The first slice uses native TypeScript stripping and has no dependencies.

```sh
node src/cli.ts run examples/arithmetic.ops
node --test
```

The lexer turns source into positioned tokens. The parser builds an expression tree and encodes precedence. The evaluator visits that tree only after the parser has consumed the entire file.

The first slice intentionally accepts one print statement, integer literals, +, *, and grouping. Statement boundaries are open for the next language decision.
