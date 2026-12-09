import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { toArticleCards } from "../pilot/to-article-cards.ts";
import { validateArticles } from "../pilot/validate-articles.ts";
import { evaluatePilotSource } from "./evaluate-pilot-source.ts";
import { parsePilotSource } from "./parse-pilot-source.ts";
import { runPilotSource } from "./run-pilot-source.ts";

const goodSource = "cards(validate(input));";
const rawSource = "\r\n  cards(input);";
const fixture = (name: string) =>
  readFileSync(new URL(`../../fixtures/pilot/${name}.json`, import.meta.url), "utf8");

test("P09 parses the raw call but statically rejects it before execution", (t) => {
  const evaluate = t.mock.fn(evaluatePilotSource);
  const validate = t.mock.fn(validateArticles);
  const convert = t.mock.fn(toArticleCards);
  assert.equal(parsePilotSource(rawSource).ok, true);

  assert.deepEqual(runPilotSource(rawSource, fixture("p08"), { evaluate, validate, convert }), {
    ok: false,
    error: {
      stage: "static",
      code: "unvalidated_input",
      span: { start: { line: 2, column: 3 }, end: { line: 2, column: 15 } },
      message: "cards requires validated input. Pass validate(input).",
    },
  });
  assert.equal(evaluate.mock.callCount(), 0);
  assert.equal(validate.mock.callCount(), 0);
  assert.equal(convert.mock.callCount(), 0);
});

test("the parser rejects invalid source before checking or evaluating it", (t) => {
  const evaluate = t.mock.fn(evaluatePilotSource);
  for (const source of ["cards(unknown);", "cards(input); cards(input);", "cards(validate(input)"]) {
    const result = runPilotSource(source, fixture("p08"), { evaluate });
    assert.ok(!result.ok);
    assert.equal(result.error.stage, "parse");
  }

  assert.deepEqual(runPilotSource("cards(input)", fixture("p08"), { evaluate }), {
    ok: false,
    error: {
      stage: "parse",
      code: "unexpected_token",
      span: { start: { line: 1, column: 13 }, end: { line: 1, column: 13 } },
      message: 'Expected ";" after the card call.',
    },
  });
  assert.equal(evaluate.mock.callCount(), 0);
});

test("P10 converts only validated fields and produces the same cards as P01", (t) => {
  const convert = t.mock.fn(toArticleCards);
  assert.deepEqual(runPilotSource(goodSource, fixture("p01"), { convert }), {
    ok: true,
    value: [
      { label: "포커스 링", href: "/accessibility/focus-ring" },
      { label: "탭 순서", href: "/accessibility/tab-order" },
    ],
  });
  assert.equal(convert.mock.callCount(), 1);
  assert.deepEqual(convert.mock.calls[0].arguments, [[
    { title: "포커스 링", url: "/accessibility/focus-ring" },
    { title: "탭 순서", url: "/accessibility/tab-order" },
  ]]);
});

test("P10 leaves invalid payloads as data or decode errors without calling conversion", (t) => {
  const convert = t.mock.fn(toArticleCards);
  assert.deepEqual(runPilotSource(goodSource, fixture("p05"), { convert }), {
    ok: false,
    error: {
      stage: "data",
      code: "type_mismatch",
      path: ["articles", 2, "title"],
      expected: "string",
      actual: "number",
    },
  });
  const invalidJson = runPilotSource(goodSource, fixture("p08"), { convert });
  assert.ok(!invalidJson.ok);
  assert.equal(invalidJson.error.stage, "json");
  assert.equal(convert.mock.callCount(), 0);
});
