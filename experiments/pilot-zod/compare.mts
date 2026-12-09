import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runPilotSource } from "../../src/pilot-language/run-pilot-source.ts";
import { formatDataPath } from "../../src/pilot/validate-articles.ts";
import { inputSchema, runBaseline, toCards } from "./baseline.ts";

const readFixture = (name: string) =>
  readFileSync(new URL(`../../fixtures/pilot/${name}.json`, import.meta.url), "utf8");
const checkedSource = "cards(validate(input));";
const fixtureNames = ["p01", "p02", "p03", "p04", "p05", "p06-null", "p06-array", "p07", "p08"];

for (const name of fixtureNames) {
  test(`${name.toUpperCase()}: same output or structured diagnostic`, (t) => {
    const text = readFixture(name);
    const convert = t.mock.fn(toCards);
    const check = t.mock.fn((input: unknown) => inputSchema.safeParse(input));
    const pilot = runPilotSource(checkedSource, text);

    assert.deepEqual(runBaseline(text, { check, convert }), pilot);
    assert.equal(convert.mock.callCount(), pilot.ok ? 1 : 0);
    assert.equal(check.mock.callCount(), name === "p08" ? 0 : 1);

    if (!pilot.ok && pilot.error.stage === "data") {
      const native = check.mock.calls[0].result;
      assert.ok(native && !native.success);
      const issue = native.error.issues[0];
      assert.deepEqual(issue.path, pilot.error.path);
      t.diagnostic(`Data path ${formatDataPath(pilot.error.path)} | Zod ${issue.code}: ${issue.message}`);
    }
    if (!pilot.ok && pilot.error.stage === "json") t.diagnostic(pilot.error.message);
  });
}

test("P09: both source checks reject passing raw input to conversion", (t) => {
  const pilot = runPilotSource("cards(input);", readFixture("p08"));
  assert.ok(!pilot.ok && pilot.error.stage === "static");
  assert.deepEqual(pilot.error.span, {
    start: { line: 1, column: 1 },
    end: { line: 1, column: 13 },
  });
  t.diagnostic(`GyeolScript 1:1–1:13 | ${pilot.error.code}: ${pilot.error.message}`);

  // Type-check the real bypass without an assertion or @ts-expect-error.
  const root = fileURLToPath(new URL(".", import.meta.url));
  const tsc = fileURLToPath(new URL("./node_modules/typescript/bin/tsc", import.meta.url));
  const check = spawnSync(process.execPath, [tsc, "-p", "tsconfig.negative.json", "--pretty", "false"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(check.status, 2, check.stderr || check.stdout);
  assert.equal(check.stderr, "");
  assert.match(check.stdout.trim(),
    /^negative\/raw-input\.ts\(4,9\): error TS2345: Argument of type 'unknown' is not assignable to parameter of type '.+'\.$/);
  t.diagnostic(check.stdout.trim());
});

test("P10: both paths convert the valid fixture and leave the converter untouched on invalid data", (t) => {
  const convert = t.mock.fn(toCards);
  assert.deepEqual(runBaseline(readFixture("p01"), { convert }), {
    ok: true,
    value: [
      { label: "포커스 링", href: "/accessibility/focus-ring" },
      { label: "탭 순서", href: "/accessibility/tab-order" },
    ],
  });
  assert.deepEqual(convert.mock.calls[0].arguments, [[
    { title: "포커스 링", url: "/accessibility/focus-ring" },
    { title: "탭 순서", url: "/accessibility/tab-order" },
  ]]);

  const denied = t.mock.fn(toCards);
  const badInput = readFixture("p05");
  assert.deepEqual(runBaseline(badInput, { convert: denied }), runPilotSource(checkedSource, badInput));
  assert.equal(denied.mock.callCount(), 0);
});
