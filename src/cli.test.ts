import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("./cli.ts", import.meta.url));
const example = fileURLToPath(new URL("../examples/arithmetic.gyeol", import.meta.url));
const runCli = (...args: string[]) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
const run = (file: string) => runCli("run", file);

const runSource = (source: string) => {
  const dir = mkdtempSync(join(tmpdir(), "gyeolscript-"));
  try {
    const file = join(dir, "test.gyeol");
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
  assert.match(result.stderr, /test\.gyeol:2:2: Unexpected character/);
});

test("an incomplete expression reports the location of the unfilled operand", () => {
  const result = runSource("print(1 + )");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.gyeol:1:11: Expected a number/);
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
  assert.match(header, /test\.gyeol:2:9: Expected ';' after the statement\.$/);
  assert.deepEqual(details, ["2 | print(2)", "  |         ^ Add ';' here."]);
});

test("requires a semicolon between statements and points to the insertion site", () => {
  const result = runSource("print(1) print(2);");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.gyeol:1:9: Expected ';' after the statement\./);
});

test("does not let a later lexical error hide an earlier parse error", () => {
  const result = runSource("print(1)\n@");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.gyeol:1:9: Expected ';' after the statement\./);
  assert.doesNotMatch(result.stderr, /Unexpected character/);
});

test("reports the lexical error when it occurs first", () => {
  const result = runSource("print(@)\nprint(2)");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.gyeol:1:7: Unexpected character "@"/);
  assert.doesNotMatch(result.stderr, /Expected ';'/);
});

test("invalid invocations show the checkout command without producing output", () => {
  for (const args of [[], ["run"], ["check", example], ["run", example, "extra"]]) {
    const result = runCli(...args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "Usage: node src/cli.ts run <file.gyeol>\n");
  }
});

test("a missing file exits nonzero without a source diagnostic or output", () => {
  const dir = mkdtempSync(join(tmpdir(), "gyeolscript-"));
  try {
    const result = run(join(dir, "missing.gyeol"));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /ENOENT.*missing\.gyeol/);
    assert.doesNotMatch(result.stderr, /missing\.gyeol:\d+:\d+:/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("blank source requires a print statement", () => {
  const result = runSource("  \n\t");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.gyeol:2:2: Expected "print"\./);
});

test("a later parse error reports the exact position and suppresses earlier output", () => {
  const result = runSource("print(7);\n\tprint(1 + );");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  const [header, ...details] = result.stderr.trimEnd().split("\n");
  assert.match(header, /test\.gyeol:2:12: Expected a number or a parenthesized expression\.$/);
  assert.deepEqual(details, ["2 | \tprint(1 + );", "  | \t          ^"]);
});
