import assert from "node:assert/strict";
import { test } from "node:test";
import { SourceError } from "../diagnostic.ts";
import { compileService } from "./compile-service.ts";

test("service execution calls helpers, evaluates branches, and returns independent records", () => {
  const choose = compileService(`
    function normalized(value: string): string {
      return trim(value);
    }
    function choose(value: string, enabled: boolean): record {
      let label = normalized(value);
      if (!enabled) {
        let disabled = "disabled";
        return { label: disabled };
      }
      if (label == "") { return { label: "empty" }; }
      return { label: label, href: "/item/" + label };
    }
  `)("choose");
  assert.deepEqual(choose("  one  ", true), { label: "one", href: "/item/one" });
  assert.deepEqual(choose("two", false), { label: "disabled" });
  assert.deepEqual(choose(" ", true), { label: "empty" });
  assert.throws(() => choose("bad", "true"), /Invalid host argument "enabled"/);
  assert.throws(() => choose("bad"), /expects 2 arguments/);
});

test("service source reports one-based positions and rejects invalid calls, bindings, and missing returns", () => {
  assert.throws(() => compileService('function demo(x: string): string {\r\n  if (x) { return "bad"; }\r\n  return "ok";\r\n}'), (error) =>
    error instanceof SourceError && error.position.line === 2 && error.position.column === 7 &&
    /Expected boolean/.test(error.message));
  for (const [source, error] of [
    ['function demo(): string { return "missing delimiter" }', /Expected ";"/],
    ['function demo(): string { return nope(); }', /Unknown function/],
    ['function demo(): string { return trim(); }', /expects 1 arguments/],
    ['function demo(): string { return trim(false); }', /Expected string/],
    ['function demo(): string { if (true) { let inner = "x"; } return inner; }', /Unknown binding/],
    ['function demo(): string { if (true) { return "x"; } }', /without returning/],
    ['function a(): string { return b(); } function b(): string { return a(); }', /Recursive call/],
    ['function demo(): record { return { a: "x", a: "y" }; }', /Duplicate field/],
  ] as const) {
    assert.throws(() => compileService(source), error);
  }
});

test("service execution rejects string growth before allocating the concatenation", () => {
  const grow = compileService('function grow(x: string): string { return x + x; }')("grow");
  assert.throws(() => grow("x".repeat(32_769)), /string exceeded/);
  assert.equal(grow("ok"), "okok");
});

test("service data supports typed fields, arrays, indexing and finite numeric addition", async () => {
  const { ServiceInputError } = await import("./service-types.ts");
  const invoke = compileService(`
    function update(input: { title: string; tags: string[]; revision: number; }): { title: string; tags: string[]; revision: number; } {
      return { title: input.title, tags: [input.tags[0], "saved"], revision: input.revision + 1 };
    }
    function empty(): string[] { return []; }
    function add(a: number, b: number): number { return a + b; }
  `);
  const update = invoke("update");
  assert.deepEqual(update({ title: "A", tags: ["one"], revision: 2 }), { title: "A", tags: ["one", "saved"], revision: 3 });
  assert.deepEqual(invoke("empty")(), []);
  assert.throws(() => update({ title: "A", tags: [], revision: 2 }), /index is out of bounds/);
  assert.throws(() => update({ title: "A", tags: [42], revision: 2 }), (error) => {
    assert.ok(error instanceof ServiceInputError);
    assert.deepEqual(error.path, ["input", "tags", 0]);
    return true;
  });
  assert.throws(() => invoke("add")(Infinity, 1), ServiceInputError);
  assert.throws(() => invoke("add")(Number.MAX_VALUE, Number.MAX_VALUE), /not finite/);
  assert.throws(() => compileService('function f(x: { tags: string[]; }): string { return x.missing; }'), /Unknown field/);
  assert.throws(() => compileService('function f(): string[] { return ["title", 1]; }'), /Expected string, received number/);
});
