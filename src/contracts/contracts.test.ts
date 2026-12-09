import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkContract } from "./check-contract.ts";
import { emitContract } from "./emit-contract.ts";
import { ContractSourceError, parseContract } from "./parse-contract.ts";
import { formatContractPath, validateContract } from "./validate-contract.ts";

const source = `
contract RuleException { reason: string; }
enum RuleSeverity { error; warning; }
contract OptInRules open {
  additionalRules?: string[];
  additionalRuleExceptions?: RuleException[];
  additionalRuleSeverity?: map<RuleSeverity>;
}
`;
const checked = checkContract(parseContract(source));
const rules = checked.get("OptInRules")!;

test("contract source errors distinguish syntax from static names and cycles", () => {
  assert.throws(() => parseContract("contract Entry { name: string }"), (error) =>
    error instanceof ContractSourceError && error.stage === "parse" && error.position.column === 31);
  assert.throws(() => checkContract(parseContract("contract Entry { name: Missing; }")), (error) =>
    error instanceof ContractSourceError && error.stage === "static" && error.position.column === 24);
  for (const source of [
    "contract Entry { name: string; name: string; }",
    "enum Severity { warning; warning; }",
    "contract Entry {} contract Entry {}",
    "contract A { b: B[]; } contract B { a: map<A>; }",
  ]) {
    assert.throws(() => checkContract(parseContract(source)), ContractSourceError);
  }
});

test("optional fields distinguish null from absence and map diagnostics preserve literal keys", () => {
  assert.equal(validateContract(checked, rules, { other: "outside this contract" }), undefined);
  const cases = [
    [{ additionalRules: null }, "$.additionalRules", "Expected array, received null."],
    [{ additionalRuleExceptions: [{}] }, "$.additionalRuleExceptions[0].reason", "Missing required field."],
    [{ additionalRuleExceptions: [{ reason: "migration", extra: "no" }] },
      "$.additionalRuleExceptions[0].extra", "Unknown field."],
    [{ additionalRuleSeverity: { "BR-008": "info" } },
      '$.additionalRuleSeverity["BR-008"]', 'Expected one of "error", "warning".'],
  ] as const;
  for (const [value, path, message] of cases) {
    const result = validateContract(checked, rules, value);
    assert.ok(result);
    assert.equal(formatContractPath(result.path), path);
    assert.equal(result.message, message);
  }
});

test("declarations are deterministic and unsupported output shapes fail before emission", () => {
  const exception = checked.get("RuleException")!;
  assert.equal(
    emitContract(exception, "typescript", "BoundraRuleException"),
    "export interface BoundraRuleException {\n  reason: string;\n}\n",
  );
  assert.equal(emitContract(exception, "rust", "RawRuleException"),
    '#[derive(Debug, ::serde::Deserialize)]\n#[serde(rename_all = "camelCase", deny_unknown_fields)]\n' +
    "struct RawRuleException {\n    reason: String,\n}\n");
  assert.throws(() => emitContract(rules, "rust"), /closed records/);
  assert.throws(() => emitContract(exception, "rust", "Self"), /Invalid declaration name/);
});

test("the contract CLI checks source before reading JSON and reserves stdout for generated declarations", () => {
  const cli = fileURLToPath(new URL("../contract-cli.ts", import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), "gyeol-contract-"));
  const schema = join(dir, "schema.gyeol");
  const data = join(dir, "input.json");
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  try {
    writeFileSync(schema, "contract Entry { name: Missing; }");
    const badSource = run("check", schema, "Entry", data);
    assert.equal(badSource.status, 2);
    assert.equal(badSource.stdout, "");
    assert.match(badSource.stderr, /schema\.gyeol:1:24: \[static\] Unknown type/);
    writeFileSync(schema, source);
    writeFileSync(data, '{"checkBoundaries":{"additionalRules":null}}');
    const invalid = run("check", schema, "OptInRules", data, "checkBoundaries");
    assert.equal(invalid.status, 1);
    assert.equal(invalid.stdout, "");
    assert.match(invalid.stderr, /\$\.checkBoundaries\.additionalRules: Expected array, received null/);
    writeFileSync(data, '{"checkBoundaries":[}');
    const malformed = run("check", schema, "OptInRules", data, "checkBoundaries");
    assert.equal(malformed.status, 1);
    assert.equal(malformed.stdout, "");
    assert.match(malformed.stderr, /\[invalid_json\] Input is not valid JSON/);

    const help = run("--help");
    assert.equal(help.status, 0);
    assert.equal(help.stderr, "");
    assert.match(help.stdout, /contract-cli\.ts check/);
    const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
    assert.equal(run("--version").stdout, `${manifest.version}\n`);

    const emitted = run("emit", schema, "RuleSeverity", "typescript");
    assert.equal(emitted.status, 0);
    assert.equal(emitted.stdout, 'export type RuleSeverity = "error" | "warning";\n');
    assert.equal(emitted.stderr, "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
