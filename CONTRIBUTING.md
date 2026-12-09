# Working on GyeolScript

Use Node.js 24.12.0 or newer. The first slice uses native TypeScript stripping and has no dependencies.

```sh
node src/cli.ts run examples/arithmetic.gyeol
node --test
```

The lexer turns source into positioned tokens. The parser builds an expression tree and encodes precedence. The evaluator visits that tree only after the parser has consumed the entire file.

See the [0.1 syntax guide](docs/syntax-v0.1.md) for the supported grammar, numeric limits, and source diagnostics.
