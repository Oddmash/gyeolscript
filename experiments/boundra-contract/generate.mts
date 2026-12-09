import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkContract } from "../../src/contracts/check-contract.ts";
import { emitContract } from "../../src/contracts/emit-contract.ts";
import { parseContract } from "../../src/contracts/parse-contract.ts";

const defaultSchema = new URL("../../fixtures/boundra/opt-in-rules.gyeol", import.meta.url);

function replaceBlock(source: string, pattern: RegExp, replacement: string): string {
  const matches = [...source.matchAll(pattern)];
  if (matches.length !== 1) throw new Error(`Expected one integration block matching ${pattern}.`);
  return source.replace(pattern, () => replacement.trimEnd());
}

/** Generates the two declaration pairs from the same checked source. */
export function compileBoundraBlocks(schema: string) {
  const contracts = checkContract(parseContract(schema));
  const exception = contracts.get("RuleException");
  const severity = contracts.get("RuleSeverity");
  if (!exception || !severity) throw new Error("The Boundra schema must define RuleException and RuleSeverity.");
  return {
    rustException: emitContract(exception, "rust", "RawRuleException"),
    rustSeverity: emitContract(severity, "rust", "RuleSeverity"),
    tsException: emitContract(exception, "typescript", "BoundraRuleException"),
    tsSeverity: emitContract(severity, "typescript", "BoundraRuleSeverity"),
  };
}

/** Renders the existing declaration slots without changing Boundra's readers or validators. */
export function renderBoundraDeclarations(schema: string, rust: string, ts: string) {
  const { rustException, rustSeverity, tsException, tsSeverity } = compileBoundraBlocks(schema);
  let native = replaceBlock(rust,
    /#\[derive\(Debug, (?:Deserialize|::serde::Deserialize)\)\]\n#\[serde\(rename_all = "camelCase", deny_unknown_fields\)\]\nstruct RawRuleException \{[^}]*\}/g,
    rustException);
  native = replaceBlock(native,
    /#\[derive\(Debug, Clone, Copy, PartialEq, Eq, (?:Deserialize|::serde::Deserialize)\)\]\n#\[serde\(rename_all = "lowercase"\)\]\npub enum RuleSeverity \{[^}]*\}/g,
    rustSeverity);
  const javascript = replaceBlock(ts,
    /(?:export type BoundraRuleSeverity = [^\n]+;\n\n)?export interface BoundraRuleException \{[^}]*\}/g,
    `${tsSeverity}\n${tsException}`)
    .replace('additionalRuleSeverity?: Readonly<Record<string, "error" | "warning">>;',
      "additionalRuleSeverity?: Readonly<Record<string, BoundraRuleSeverity>>;");
  return { native, javascript };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const checkout = process.argv[2];
  if (!checkout) throw new Error("Pass a disposable Boundra checkout to generate into.");
  const rust = resolve(checkout, "crates/core/src/lib.rs");
  const ts = resolve(checkout, "packages/config/src/index.ts");
  const generated = renderBoundraDeclarations(
    readFileSync(defaultSchema, "utf8"), readFileSync(rust, "utf8"), readFileSync(ts, "utf8"),
  );
  writeFileSync(rust, generated.native);
  writeFileSync(ts, generated.javascript);
}
