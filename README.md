# GyeolScript

GyeolScript checks and shares data contracts across tools. A contract describes the structure of a JSON input and can generate standalone Rust or TypeScript declarations for supported types. Boundra's optional-rule settings are the first integration.

With Node.js 24.12.0 or newer, try the arithmetic interpreter or generate the TypeScript exception type used by Boundra.

```sh
node src/cli.ts run examples/arithmetic.gyeol
node src/contract-cli.ts emit fixtures/boundra/opt-in-rules.gyeol RuleException typescript BoundraRuleException
```

- [Supported behavior and compatibility](docs/compatibility-v1.md)
- [Boundra comparison and verification](docs/boundra-contract.md)
- [Arithmetic syntax](docs/syntax-v0.1.md)
- [Contributor commands](CONTRIBUTING.md)

The [article pilot](docs/first-use-case.md) records an earlier experiment and the conditions for downstream adoption.
