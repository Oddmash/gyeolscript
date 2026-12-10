import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [betaRoot, candidateRoot, ...extra] = process.argv.slice(2);
if (!betaRoot || !candidateRoot || extra.length) {
  throw new Error("Usage: node experiments/release-compatibility/replay.mts <beta-source> <rc-source>");
}
const beta = resolve(betaRoot);
const candidate = resolve(candidateRoot);

/** Runs one archived CLI without writing to the archive and returns its exit status and streams. */
function invoke(root: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [join(root, "src", "contract-cli.ts"), ...args], { encoding: "utf8" });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.notEqual(result.status, null);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function expectVersion(root: string, version: string) {
  assert.deepEqual(invoke(root, "--version"), { status: 0, stdout: `${version}\n`, stderr: "" });
}

expectVersion(beta, "0.3.0-beta.1");
expectVersion(candidate, "0.3.0-rc.1");

const work = mkdtempSync(join(tmpdir(), "gyeol rollback "));
try {
  const schema = join(work, "contract.gyeol");
  const input = join(work, "input.json");
  writeFileSync(schema, [
    "contract RuleException { rule: string; reason: string; }",
    "enum Channel { preview; stable; }",
    "contract Manifest { exceptions: RuleException[]; channel: Channel; }",
    "contract Reserved { type: string; self: string; }",
    "enum ReservedChannel { preview; self; }",
    "contract String { value: string; }",
  ].join("\n"));

  // Both distributions read the very same inputs, so stderr's file prefix is comparable.
  const checks = [
    ['{"exceptions":[{"rule":"BR-001","reason":"reviewed"}],"channel":"stable"}', 0, ""],
    ['{"exceptions":[{"rule":"BR-001"}],"channel":"stable"}', 1, "$.exceptions[0].reason:"],
    ['{"exceptions":[{"rule":"BR-001","reason":1}],"channel":"stable"}', 1, "$.exceptions[0].reason:"],
    ['{"exceptions":[}', 1, "[invalid_json]"],
  ] as const;
  for (const [json, status, diagnostic] of checks) {
    writeFileSync(input, json);
    const fromBeta = invoke(beta, "check", schema, "Manifest", input);
    const fromRC = invoke(candidate, "check", schema, "Manifest", input);
    assert.deepEqual(fromRC, fromBeta);
    assert.equal(fromRC.status, status);
    assert.equal(fromRC.stdout, "");
    if (diagnostic) {
      assert.ok(fromRC.stderr.startsWith(`${input}: ${diagnostic}`), fromRC.stderr);
    } else {
      assert.equal(fromRC.stderr, "");
    }
  }

  for (const name of ["RuleException", "Channel"]) {
    for (const target of ["typescript", "rust"]) {
      const fromBeta = invoke(beta, "emit", schema, name, target);
      const fromRC = invoke(candidate, "emit", schema, name, target);
      assert.deepEqual(fromRC, fromBeta);
      assert.equal(fromRC.status, 0);
      assert.notEqual(fromRC.stdout, "");
      assert.equal(fromRC.stderr, "");
    }
  }
  for (const name of ["Reserved", "ReservedChannel", "String"]) {
    const fromBeta = invoke(beta, "emit", schema, name, "typescript");
    const fromRC = invoke(candidate, "emit", schema, name, "typescript");
    assert.deepEqual(fromRC, fromBeta);
    assert.equal(fromRC.status, 0);
    assert.equal(fromRC.stderr, "");
  }
  console.log("Shared validation and supported declarations match.");

  for (const name of ["Reserved", "ReservedChannel"]) {
    const fromBeta = invoke(beta, "emit", schema, name, "rust");
    const fromRC = invoke(candidate, "emit", schema, name, "rust");
    assert.equal(fromBeta.status, 2);
    assert.equal(fromBeta.stdout, "");
    assert.match(fromBeta.stderr, /Unsupported Rust/);
    assert.equal(fromRC.status, 0);
    assert.equal(fromRC.stderr, "");
    assert.match(fromRC.stdout, /#\[serde\(rename = "self"\)\]/);
    if (name === "Reserved") assert.match(fromRC.stdout, /#\[serde\(rename = "type"\)\]/);
  }

  const betaString = invoke(beta, "emit", schema, "String", "rust");
  assert.equal(betaString.status, 0);
  assert.equal(betaString.stderr, "");
  assert.match(betaString.stdout, /struct String \{\n    value: String,/);
  const candidateString = invoke(candidate, "emit", schema, "String", "rust");
  assert.equal(candidateString.status, 0);
  assert.equal(candidateString.stderr, "");
  assert.match(candidateString.stdout, /struct String \{\n    value: ::std::string::String,/);
  console.log("Rust reserved names and the String declaration require the RC for regeneration.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
