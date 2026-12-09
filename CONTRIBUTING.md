# Working on OpScript

Use Node.js 24. The first slice uses native TypeScript stripping and has no dependencies.

```sh
node src/cli.ts run examples/arithmetic.ops
node --test
```

The lexer turns source into positioned tokens. The parser builds an expression tree and encodes precedence. The evaluator visits that tree only after the parser has consumed the entire file.

See the [0.1 syntax guide](docs/syntax-v0.1.md) for the supported grammar, numeric limits, and source diagnostics.
