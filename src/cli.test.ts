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
  const result = runSource("print((1 + 2) * 3)");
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

test("does not run a valid prefix of a file that contains a second statement", () => {
  const result = runSource("print(3)\nprint(4)");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test\.ops:2:1: Expected end of file/);
});
