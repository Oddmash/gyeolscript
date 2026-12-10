import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../../src/contract-cli.ts", import.meta.url));
const tsc = fileURLToPath(new URL("../../experiments/pilot-zod/node_modules/typescript/bin/tsc", import.meta.url));

function command(cwd: string, executable: string, args: string[], status = 0) {
  const result = spawnSync(executable, args, { cwd, encoding: "utf8" });
  assert.ifError(result.error);
  assert.equal(result.status, status, `${executable} ${args.join(" ")}\n${result.stdout}${result.stderr}`);
  return result;
}

function project(t: TestContext, name: string): string {
  const root = mkdtempSync(join(tmpdir(), `gyeolscript ${name} `));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL(`./${name}/`, import.meta.url), root, { recursive: true });
  return root;
}

function check(cwd: string, schema: string, contract: string, file: string, root?: string, error?: RegExp) {
  const result = command(cwd, process.execPath,
    [cli, "check", schema, contract, file, ...(root ? [root] : [])], error ? 1 : 0);
  assert.equal(result.stdout, "");
  if (error) assert.match(result.stderr, error);
  else assert.equal(result.stderr, "");
}

function emit(cwd: string, schema: string, name: string, target: "typescript" | "rust", path: string) {
  const result = command(cwd, process.execPath, [cli, "emit", schema, name, target]);
  assert.equal(result.stderr, "");
  writeFileSync(join(cwd, path), result.stdout);
}

function json(cwd: string, name: string, value: unknown) {
  writeFileSync(join(cwd, name), JSON.stringify(value));
}

test("TypeScript content catalog builds against the generated type and produces escaped routes", (t) => {
  const root = project(t, "catalog");
  check(root, "catalog.gyeol", "Catalog", "input.json");
  emit(root, "catalog.gyeol", "Article", "typescript", "article.generated.ts");
  writeFileSync(join(root, "package.json"), '{"type":"module"}');
  const flags = [tsc, "--noEmit", "--target", "ES2022", "--module", "NodeNext",
    "--allowImportingTsExtensions", "--strict", "--typeRoots", join(tsc, "../../../@types")];
  command(root, process.execPath, [...flags, "consumer.ts"]);
  assert.deepEqual(JSON.parse(command(root, process.execPath, ["consumer.ts", "input.json"]).stdout), [
    { label: "키보드 포커스", href: "/articles/keyboard-focus" },
    { label: "접근성", href: "/articles/accessibility" },
  ]);

  json(root, "escaped.json", { articles: [{ title: "Special", slug: "a/b c" }] });
  check(root, "catalog.gyeol", "Catalog", "escaped.json");
  assert.deepEqual(JSON.parse(command(root, process.execPath, ["consumer.ts", "escaped.json"]).stdout), [
    { label: "Special", href: "/articles/a%2Fb%20c" },
  ]);

  json(root, "invalid.json", { articles: [{ title: "Fine", slug: "fine" }, { title: "Wrong", slug: 42 }] });
  check(root, "catalog.gyeol", "Catalog", "invalid.json", undefined,
    /\$\.articles\[1\]\.slug: Expected string, received number/);
  writeFileSync(join(root, "invalid-consumer.ts"),
    'import type { Article } from "./article.generated.ts";\nconst article: Article = { title: "Wrong", slug: 42 };\n');
  const wrongType = command(root, process.execPath, [...flags, "--pretty", "false", "invalid-consumer.ts"], 2);
  assert.match(wrongType.stdout, /invalid-consumer.*TS2322: Type 'number' is not assignable to type 'string'/);

  json(root, "missing.json", { articles: [{ title: "Missing slug" }] });
  check(root, "catalog.gyeol", "Catalog", "missing.json", undefined,
    /\$\.articles\[0\]\.slug: Missing required field/);
  writeFileSync(join(root, "missing-consumer.ts"),
    'import type { Article } from "./article.generated.ts";\nconst article: Article = { title: "Missing slug" };\n');
  const missingField = command(root, process.execPath, [...flags, "--pretty", "false", "missing-consumer.ts"], 2);
  assert.match(missingField.stdout, /missing-consumer.*TS2741: Property 'slug' is missing/);
});

test("Rust release manifest compiles the record and enum and rejects invalid inputs in both readers", (t) => {
  const root = project(t, "release-gate");
  emit(root, "release.gyeol", "String", "rust", "src/release.generated.rs");
  emit(root, "release.gyeol", "Channel", "rust", "src/channel.generated.rs");
  command(root, "cargo", ["build", "--locked", "--target-dir", join(root, "target")]);
  const binary = join(root, "target", "debug", process.platform === "win32"
    ? "gyeol-example-release-gate.exe" : "gyeol-example-release-gate");

  check(root, "release.gyeol", "Manifest", "input.json");
  assert.equal(command(root, binary, ["input.json"]).stdout, "docs@0.3.0 preview documentation/docs-team\n");

  const manifest = JSON.parse(readFileSync(join(root, "input.json"), "utf8"));
  json(root, "stable.json", { ...manifest, channel: "stable" });
  check(root, "release.gyeol", "Manifest", "stable.json");
  assert.equal(command(root, binary, ["stable.json"]).stdout, "docs@0.3.0 approved documentation/docs-team\n");

  json(root, "self.json", { ...manifest, channel: "self" });
  check(root, "release.gyeol", "Manifest", "self.json");
  assert.equal(command(root, binary, ["self.json"]).stdout, "docs@0.3.0 local documentation/docs-team\n");

  const invalid: readonly [string, unknown, RegExp, RegExp][] = [
    ["channel.json", { ...manifest, channel: "nightly" }, /\$\.channel: Expected one of/, /unknown variant `nightly`/],
    ["version.json", { ...manifest, release: { service: "docs" } }, /\$\.release\.version: Missing required field/, /missing field `version`/],
    ["wrong-version.json", { ...manifest, release: { ...manifest.release, version: 42 } },
      /\$\.release\.version: Expected string, received number/, /invalid type: integer .* expected a string/],
    ["extension.json", { ...manifest, release: { ...manifest.release, extra: "no" } }, /\$\.release\.extra: Unknown field/, /unknown field `extra`/],
  ];
  for (const [file, value, gyeolError, rustError] of invalid) {
    json(root, file, value);
    check(root, "release.gyeol", "Manifest", file, undefined, gyeolError);
    const result = command(root, binary, [file], 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, rustError);
  }
});

test("Nested build matrix validates optional settings, keeps paths exact and builds a job plan", (t) => {
  const root = project(t, "build-matrix");
  check(root, "matrix.gyeol", "Matrix", "input.json", "matrix");
  assert.deepEqual(JSON.parse(command(root, process.execPath, ["consumer.mjs", "input.json"]).stdout), [
    { platform: "linux-x64", name: "web", profile: "debug" },
    { platform: "linux-x64", name: "worker", profile: "production" },
    { platform: "macos-arm64", name: "desktop", profile: "debug" },
  ]);

  json(root, "unknown-profile.json", { matrix: { platforms: { "linux-x64": [
    { name: "app" }, { name: "worker", profile: "fast" },
  ] } } });
  check(root, "matrix.gyeol", "Matrix", "unknown-profile.json", "matrix",
    /\$\.matrix\.platforms\["linux-x64"\]\[1\]\.profile: Expected one of/);

  json(root, "null-profile.json", { matrix: { platforms: { "linux-x64": [{ name: "app", profile: null }] } } });
  check(root, "matrix.gyeol", "Matrix", "null-profile.json", "matrix",
    /\$\.matrix\.platforms\["linux-x64"\]\[0\]\.profile: Expected one of/);

  json(root, "wrong-shape.json", { matrix: { platforms: { "linux-x64": null } } });
  check(root, "matrix.gyeol", "Matrix", "wrong-shape.json", "matrix",
    /\$\.matrix\.platforms\["linux-x64"\]: Expected array, received null/);

  writeFileSync(join(root, "bad-json.json"), '{"matrix": [}');
  check(root, "matrix.gyeol", "Matrix", "bad-json.json", "matrix", /\[invalid_json\]/);
});
