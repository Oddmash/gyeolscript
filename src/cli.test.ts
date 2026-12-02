import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
const example = fileURLToPath(new URL("../examples/arithmetic.ops", import.meta.url));
const run = (file: string) => spawnSync(process.execPath, [cli, "run", file], { encoding: "utf8" });

const runSource = (source: string) => {
  const dir = mkdtempSync(join(tmpdir(), "opscript-"));
  try {
    const file = join(dir, "test.ops");
    writeFileSync(file, source);
    return run(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("runs the checked-in example with multiplication before addition", () => {
  const result = run(example);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "7\n");
  assert.equal(result.stderr, "");
});

test("grouping overrides operator precedence", () => {
  const result = runSource("print((1 + 2) * 3);");
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "9\n");
});

test("an invalid character reports its line and column without output", () => {
  const result = runSource("print(1 +\r\n @)");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.ops:2:2: Unexpected character/);
});

test("an incomplete expression reports the location of the unfilled operand", () => {
  const result = runSource("print(1 + )");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.ops:1:11: Expected a number/);
});

test("continues an expression after a newline and runs both terminated statements", () => {
  const result = runSource("print(1 +\n  2);\nprint(3);");
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "3\n3\n");
  assert.equal(result.stderr, "");
});

test("allows multiple terminated statements on one line", () => {
  const result = runSource("print(1); print(2);");
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "1\n2\n");
  assert.equal(result.stderr, "");
});

test("reports a missing final semicolon without executing the valid prefix", () => {
  const result = runSource("print(1);\r\nprint(2)\r\n");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  const [header, ...details] = result.stderr.trimEnd().split("\n");
  assert.match(header, /test\.ops:2:9: Expected ';' after the statement\.$/);
  assert.deepEqual(details, ["2 | print(2)", "  |         ^ Add ';' here."]);
});

test("requires a semicolon between statements and points to the insertion site", () => {
  const result = runSource("print(1) print(2);");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.ops:1:9: Expected ';' after the statement\./);
});

test("does not let a later lexical error hide an earlier parse error", () => {
  const result = runSource("print(1)\n@");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.ops:1:9: Expected ';' after the statement\./);
  assert.doesNotMatch(result.stderr, /Unexpected character/);
});

test("reports the lexical error when it occurs first", () => {
  const result = runSource("print(@)\nprint(2)");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.ops:1:7: Unexpected character "@"/);
  assert.doesNotMatch(result.stderr, /Expected ';'/);
});
