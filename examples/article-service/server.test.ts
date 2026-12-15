import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createArticleServer } from "./server.ts";

function storePath(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "gyeol article "));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return join(root, "articles.json");
}

async function start(path: string) {
  const server = createArticleServer(path);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return {
    base: `http://127.0.0.1:${address.port}`,
    close: async () => {
      const closed = once(server, "close");
      server.close();
      server.closeAllConnections();
      await closed;
    },
  };
}

const articlePath = "/v1/articles";
const input = { title: " 키보드 포커스 ", slug: "keyboard-focus", tags: ["a11y"] };

function create(base: string, value: unknown) {
  return fetch(base + articlePath, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(value),
  });
}

test("article service creates once and reads the same record after restart", async (t) => {
  const path = storePath(t);
  let server = await start(path);
  let location = "";
  let original: unknown;
  try {
    const empty = await fetch(server.base + articlePath);
    assert.deepEqual(await empty.json(), { items: [] });

    const responses = await Promise.all([create(server.base, input), create(server.base, input)]);
    assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409]);
    const created = responses.find(({ status }) => status === 201)!;
    location = created.headers.get("location") ?? "";
    const { id, ...article } = await created.json();
    assert.equal(location, `${articlePath}/${id}`);
    assert.deepEqual(article, { title: "키보드 포커스", slug: "keyboard-focus", tags: ["a11y"], revision: 1 });
    original = { id, ...article };
    const conflict = responses.find(({ status }) => status === 409)!;
    assert.deepEqual(await conflict.json(), { code: "duplicate_article" });
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), { version: 1, articles: [original] });
  } finally {
    await server.close();
  }

  server = await start(path);
  try {
    const stored = await fetch(server.base + location);
    assert.equal(stored.status, 200);
    assert.deepEqual(await stored.json(), original);
    assert.deepEqual(await (await fetch(server.base + articlePath)).json(), { items: [original] });
  } finally {
    await server.close();
  }
});

test("article service reports input paths without persisting rejected requests", async (t) => {
  const server = await start(storePath(t));
  try {
    const invalid = await create(server.base, { ...input, tags: [42] });
    assert.equal(invalid.status, 422);
    assert.deepEqual(await invalid.json(), { code: "invalid_contract", path: "$.tags[0]" });
    const domain = await create(server.base, { ...input, slug: "invalid/slug" });
    assert.equal(domain.status, 422);
    assert.deepEqual(await domain.json(), { code: "invalid_article", path: "$.slug" });
    assert.deepEqual(await (await fetch(server.base + articlePath)).json(), { items: [] });
    const missing = await fetch(`${server.base}${articlePath}/00000000-0000-0000-0000-000000000000`);
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { code: "not_found" });
  } finally {
    await server.close();
  }
});

test("article service refuses to start on incompatible storage without rewriting the file", (t) => {
  const path = storePath(t);
  const contents = '{"version":1,"articles":[{"title":42}]}';
  writeFileSync(path, contents);
  assert.throws(() => createArticleServer(path), /Invalid host argument/);
  assert.equal(readFileSync(path, "utf8"), contents);
});

test("article service keeps memory unchanged when a snapshot cannot be written", async (t) => {
  const path = join(storePath(t), "missing-parent", "articles.json");
  const server = await start(path);
  try {
    const failed = await create(server.base, input);
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), { code: "internal_error" });
    assert.deepEqual(await (await fetch(server.base + articlePath)).json(), { items: [] });
  } finally {
    await server.close();
  }
});
