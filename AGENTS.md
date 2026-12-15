# GyeolScript

Follow the [Oddmash organization working agreements](https://github.com/Oddmash/.github/blob/main/AGENTS.md). Use topic branches targeting `develop`. Changes may be promoted from `develop` to `main` with maintainer authorization and passing CI. Promoting code does not authorize a tag, release, or deployment.

GyeolScript is a public repository with a mentoring workflow. For internal changes made by the maintainer and their mentor, the maintainer may authorize a normal merge without a separate independent reviewer. This exception does not bypass GitHub-enforced rules, skip CI, or apply to external contributions or other Oddmash repositories. Follow the [mentoring workflow](docs/learning-workflow.md).

- Keep lexing, parsing, static checking, and evaluation separate. Do not evaluate source through JavaScript eval or Function.
- Keep diagnostic positions 1-based and preserve source spans when adding syntax.
- Do not expand the language grammar without a decision and behavior tests. Record learning checkpoints before implementing undecided language semantics.
- Repository visibility, licensing, package registry publication, and release approval are separate decisions.

- Follow [the architecture boundaries](docs/architecture.md) before expanding the compiler or adding adapters, and [the release policy](docs/release-policy.md) for tags, artifacts, and publication.
