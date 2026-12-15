# GyeolScript

GyeolScript checks and shares data contracts across tools. A contract describes the structure of a JSON input and can generate standalone Rust or TypeScript declarations for supported types. Boundra's optional-rule settings are the first integration. GyeolScript is in prerelease.

Install the CLI or browse all tagged versions on the [download page](https://oddmash.github.io/gyeolscript/). The current release candidate is available with `pnpm add -D @oddmash/gyeolscript@0.3.0-rc.2`. See all published versions on [npm](https://www.npmjs.com/package/@oddmash/gyeolscript?activeTab=versions).

With Node.js 24.12.0 or newer, try the arithmetic interpreter or generate the TypeScript exception type used by Boundra.

```sh
node src/cli.ts run examples/arithmetic.gyeol
node src/contract-cli.ts emit fixtures/boundra/opt-in-rules.gyeol RuleException typescript BoundraRuleException
```

- [Current beta behavior](docs/beta-contract.md)
- [Boundra comparison and verification](docs/boundra-contract.md)
- [Three consumer examples and their checks](examples/verification/README.md)
- [Arithmetic syntax](docs/syntax-v0.1.md)
- [Contributor commands](CONTRIBUTING.md)
- [Release readiness and next work](docs/next-steps.md)
- [Pinned candidate and consumer compatibility](docs/consumer-compatibility.md)
- [Runnable HTTP contract service](examples/contract-http/README.md)
- [Service runtime syntax](docs/service-runtime.md)
- [Persistent article service](examples/article-service/README.md)
- [Architecture and extension boundaries](docs/architecture.md)
- [Release policy](docs/release-policy.md)

The [article pilot](docs/first-use-case.md) records an earlier experiment and the conditions for downstream adoption.
