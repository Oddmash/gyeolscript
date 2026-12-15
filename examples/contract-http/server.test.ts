import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { test, type TestContext } from "node:test";
import { createPreviewServer } from "./server.ts";

async function start(t: TestContext): Promise<string> {
  const server = createPreviewServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return `http://127.0.0.1:${address.port}`;
}

function post(url: string, body: string | Uint8Array, contentType = "application/json") {
  return fetch(`${url}/v1/preview`, {
    method: "POST",
    headers: { "content-type": contentType },
    body: typeof body === "string" ? body : Uint8Array.from(body).buffer,
  });
}

test("HTTP preview uses the contract to admit JSON and returns a valid preview", async (t) => {
  const url = await start(t);
  const response = await post(url, '{"title":" 접근성 ","slug":"accessible-tabs"}', "application/json; charset=UTF-8");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^application\/json/);
  assert.deepEqual(await response.json(), { label: "접근성", href: "/articles/accessible-tabs" });
});

test("HTTP preview distinguishes transport, JSON, contract and service errors", async (t) => {
  const url = await start(t);
  const cases = [
    ["{", "application/json", 400, { code: "invalid_json" }],
    [Uint8Array.of(0xff), "application/json", 400, { code: "invalid_utf8" }],
    ["{}", "text/plain", 415, { code: "unsupported_media_type" }],
    ['{"title":42,"slug":"tabs"}', "application/json", 422, { code: "invalid_contract", path: "$.title" }],
    ['{"title":"Tabs","slug":"tabs","extra":true}', "application/json", 422, { code: "invalid_contract", path: "$.extra" }],
    ['{"title":" ","slug":"good-slug"}', "application/json", 422, { code: "invalid_preview", path: "$.title" }],
    ['{"title":"Tabs","slug":"a/b"}', "application/json", 422, { code: "invalid_preview", path: "$.slug" }],
  ] as const;
  for (const [body, mediaType, status, error] of cases) {
    const response = await post(url, body, mediaType);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), error);
  }

  const wrongMethod = await fetch(`${url}/v1/preview`);
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get("allow"), "POST");
  assert.deepEqual(await wrongMethod.json(), { code: "method_not_allowed" });

  const missing = await fetch(`${url}/missing`);
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { code: "not_found" });
});

test("HTTP preview rejects oversized requests with and without a declared size", async (t) => {
  const url = await start(t);
  const declared = await post(url, "x".repeat(8193));
  assert.equal(declared.status, 413);
  assert.deepEqual(await declared.json(), { code: "body_too_large" });

  const streamed = await new Promise<{ status: number | undefined; body: unknown }>((resolve, reject) => {
    const outgoing = request(`${url}/v1/preview`, {
      method: "POST",
      headers: { "content-type": "application/json", "transfer-encoding": "chunked" },
    }, async (incoming) => {
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of incoming) chunks.push(chunk);
        resolve({ status: incoming.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()) });
      } catch (error) {
        reject(error);
      }
    });
    outgoing.on("error", reject);
    outgoing.write("x".repeat(4096));
    outgoing.end("x".repeat(4097));
  });
  assert.deepEqual(streamed, { status: 413, body: { code: "body_too_large" } });
});
