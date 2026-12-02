# OpScript

Follow the [Oddmash organization working agreements](https://github.com/Oddmash/.github/blob/main/AGENTS.md). Use topic branches targeting develop. Keep main for releases after the required checks and independent review.

- Keep lexing, parsing, static checking, and evaluation separate. Do not evaluate source through JavaScript eval or Function.
- Keep diagnostic positions 1-based and preserve source spans when adding syntax.
- Do not expand the language grammar without a decision and behavior tests. Record learning checkpoints before implementing undecided language semantics.
- Keep the initial repository private. Publication and licensing are separate decisions.
