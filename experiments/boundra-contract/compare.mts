import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderBoundraDeclarations } from "./generate.mts";

const [original, generated] = process.argv.slice(2).map((path) => resolve(path));
if (!original || !generated) throw new Error("Pass baseline and generated Boundra checkouts with built CLIs.");
const cli = fileURLToPath(new URL("../../src/contract-cli.ts", import.meta.url));
const schema = new URL("../../fixtures/boundra/opt-in-rules.gyeol", import.meta.url);
const nativePath = "crates/core/src/lib.rs";
const tsPath = "packages/config/src/index.ts";
const fixture = readFileSync(join(original, "fixtures/config-conformance/boundra.config.json"), "utf8");

const project = mkdtempSync(join(tmpdir(), "gyeol-boundra-compare-"));
try {
  const configPath = join(project, "boundra.config.json");
  for (const child of ["bounded-contexts", "libraries", "products", "native"]) mkdirSync(join(project, child));

  function boundra(checkout: string) {
    const binary = process.platform === "win32" ? "boundra.exe" : "boundra";
    const result = spawnSync(join(checkout, "target/debug", binary),
      ["check-boundaries", "--root", project, "--format", "json"], { encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.stderr, "");
    return { status: result.status, report: JSON.parse(result.stdout) };
  }

  function compare(label: string, text: string, status: number, constraint: RegExp | undefined) {
    writeFileSync(configPath, text);
    const baseline = boundra(original);
    const candidate = boundra(generated);
    assert.equal(baseline.status, status);
    assert.deepEqual(candidate, baseline);

    const check = spawnSync(process.execPath, [cli, "check", fileURLToPath(schema), "OptInRules", configPath, "checkBoundaries"], { encoding: "utf8" });
    assert.ifError(check.error);
    assert.equal(check.status, status === 0 ? 0 : 1);
    assert.equal(check.stdout, "");
    if (constraint) {
      assert.match(check.stderr, constraint);
      console.log(`${label} | Boundra: ${baseline.report.errors[0].message.replaceAll(project, "<root>")}`);
      console.log(`${label} | GyeolScript: ${check.stderr.trim().replaceAll(project, "<root>")}`);
    } else {
      assert.equal(check.stderr, "");
      console.log(`${label} | both Boundra paths and GyeolScript accepted the input`);
    }
  }

  compare("current conformance fixture", fixture, 0, undefined);
  compare("historic null rules", '{"checkBoundaries":{"additionalRules":null}}', 2,
    /\$\.checkBoundaries\.additionalRules: Expected array, received null/);
  const invalid = JSON.parse(fixture);
  delete invalid.checkBoundaries.additionalRuleExceptions[0].reason;
  compare("missing exception reason", JSON.stringify(invalid), 2,
    /\$\.checkBoundaries\.additionalRuleExceptions\[0\]\.reason: Missing required field/);

  const text = readFileSync(schema, "utf8");
  const rust = readFileSync(join(original, nativePath), "utf8");
  const typescript = readFileSync(join(original, tsPath), "utf8");
  const before = renderBoundraDeclarations(text.replace("  warning;\n", ""), rust, typescript);
  const after = renderBoundraDeclarations(text, before.native, before.javascript);
  assert.equal(after.native, readFileSync(join(generated, nativePath), "utf8"));
  assert.equal(after.javascript, readFileSync(join(generated, tsPath), "utf8"));
  assert.doesNotMatch(before.native, /    Warning,/);
  assert.doesNotMatch(before.javascript, /export type BoundraRuleSeverity = "error" \| "warning"/);
  assert.match(after.native, /    Warning,/);
  assert.match(after.javascript, /export type BoundraRuleSeverity = "error" \| "warning"/);
  console.log("warning enum replay | one schema member regenerates both declarations");
} finally {
  rmSync(project, { recursive: true, force: true });
}
