import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runArticlePilot } from "./run-article-pilot.ts";
import { toArticleCards } from "./to-article-cards.ts";
import {
  formatDataPath,
  validateArticles,
  type ArticleValidationFailure,
} from "./validate-articles.ts";

function fixture(name: string): string {
  return readFileSync(new URL(`../../fixtures/pilot/${name}.json`, import.meta.url), "utf8");
}

test("P01 preserves order, strips extra keys, and builds cards from fresh validated records", (t) => {
  const text = fixture("p01");
  const input = JSON.parse(text);
  const before = structuredClone(input);
  for (const article of input.articles) Object.freeze(article);
  Object.freeze(input.articles);
  Object.freeze(input);

  const validated = validateArticles(input);
  const articles = [
    { title: "포커스 링", url: "/accessibility/focus-ring" },
    { title: "탭 순서", url: "/accessibility/tab-order" },
  ];
  assert.deepEqual(validated, { ok: true, value: { articles } });
  assert.ok(validated.ok);
  assert.notEqual(validated.value, input);
  assert.notEqual(validated.value.articles, input.articles);
  assert.notEqual(validated.value.articles[1], input.articles[1]);
  assert.deepEqual(input, before);

  const convert = t.mock.fn(toArticleCards);
  assert.deepEqual(runArticlePilot(text, { convert }), {
    ok: true,
    value: [
      { label: "포커스 링", href: "/accessibility/focus-ring" },
      { label: "탭 순서", href: "/accessibility/tab-order" },
    ],
  });
  assert.equal(convert.mock.callCount(), 1);
  assert.deepEqual(convert.mock.calls[0].arguments, [articles]);
});

test("P02 accepts an empty list and returns no cards", () => {
  assert.deepEqual(runArticlePilot(fixture("p02")), { ok: true, value: [] });
});

type DataError = ArticleValidationFailure["error"];
const failures: { fixtureName: string; error: DataError; displayPath: string }[] = [
  {
    fixtureName: "p03",
    error: { stage: "data", code: "missing_field", path: ["articles"], expected: "array" },
    displayPath: "articles",
  },
  {
    fixtureName: "p04",
    error: { stage: "data", code: "type_mismatch", path: ["articles"], expected: "array", actual: "object" },
    displayPath: "articles",
  },
  {
    fixtureName: "p05",
    error: { stage: "data", code: "type_mismatch", path: ["articles", 2, "title"], expected: "string", actual: "number" },
    displayPath: "articles[2].title",
  },
  {
    fixtureName: "p06-null",
    error: { stage: "data", code: "type_mismatch", path: ["articles", 0], expected: "object", actual: "null" },
    displayPath: "articles[0]",
  },
  {
    fixtureName: "p06-array",
    error: { stage: "data", code: "type_mismatch", path: ["articles", 0], expected: "object", actual: "array" },
    displayPath: "articles[0]",
  },
  {
    fixtureName: "p07",
    error: { stage: "data", code: "missing_field", path: ["articles", 0, "url"], expected: "string" },
    displayPath: "articles[0].url",
  },
];

for (const { fixtureName, error, displayPath } of failures) {
  test(`${fixtureName.toUpperCase()} reports ${displayPath} without calling conversion or returning cards`, (t) => {
    const text = fixture(fixtureName);
    const convert = t.mock.fn(toArticleCards);
    const expected = { ok: false, error };
    assert.deepEqual(validateArticles(JSON.parse(text)), expected);

    const result = runArticlePilot(text, { convert });
    assert.deepEqual(result, expected);
    assert.ok(!result.ok && result.error.stage === "data");
    assert.equal(formatDataPath(result.error.path), displayPath);
    assert.equal(convert.mock.callCount(), 0);
  });
}

test("P08 rejects malformed JSON before validation or conversion", (t) => {
  const validate = t.mock.fn(validateArticles);
  const convert = t.mock.fn(toArticleCards);
  assert.deepEqual(runArticlePilot(fixture("p08"), { validate, convert }), {
    ok: false,
    error: { stage: "json", code: "invalid_json", message: "Input is not valid JSON." },
  });
  assert.equal(validate.mock.callCount(), 0);
  assert.equal(convert.mock.callCount(), 0);
});

test("the validator rejects null, arrays, and primitives at the root", () => {
  for (const [input, actual] of [[null, "null"], [[], "array"], [42, "number"]] as const) {
    const result = validateArticles(input);
    assert.deepEqual(result, {
      ok: false,
      error: { stage: "data", code: "type_mismatch", path: [], expected: "object", actual },
    });
    assert.ok(!result.ok);
    assert.equal(formatDataPath(result.error.path), "$");
  }
});

test("the validator reports the first error by row, then title before url", () => {
  assert.deepEqual(validateArticles({ articles: [{ title: 42 }, null] }), {
    ok: false,
    error: {
      stage: "data",
      code: "type_mismatch",
      path: ["articles", 0, "title"],
      expected: "string",
      actual: "number",
    },
  });
});

test("the validator distinguishes a present non-string url from a missing url", () => {
  assert.deepEqual(validateArticles({ articles: [{ title: "Title", url: null }] }), {
    ok: false,
    error: {
      stage: "data",
      code: "type_mismatch",
      path: ["articles", 0, "url"],
      expected: "string",
      actual: "null",
    },
  });
});

test("empty titles and non-URL strings remain valid without normalization", () => {
  const result = runArticlePilot('{"articles":[{"title":"","url":"not a URL"}]}');
  assert.deepEqual(result, { ok: true, value: [{ label: "", href: "not a URL" }] });
});
