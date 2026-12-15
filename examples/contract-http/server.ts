import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileContracts } from "../../src/contracts/compile-contracts.ts";
import { formatContractPath } from "../../src/contracts/validate-contract.ts";
import { compileService } from "../../src/service-language/compile-service.ts";
import { decodeJson } from "../../src/shared/decode-json.ts";

const maxBodyBytes = 8 * 1024;
const previewPath = "/v1/preview";

function sendJson(response: ServerResponse, status: number, value: object) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

async function readBody(request: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  // Keep the socket open long enough to send 413 when leaving the iterator early.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBodyBytes) return undefined;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

/**
 * Compiles the service contract at startup. Each HTTP request is decoded and
 * validated before domain logic runs, and the outbound value is validated
 * before the success response is sent.
 */
export function createPreviewServer() {
  const schema = readFileSync(new URL("./preview.gyeol", import.meta.url), "utf8");
  const selectContract = compileContracts(schema);
  const input = selectContract("PreviewRequest");
  const output = selectContract("PreviewResponse");
  const failure = selectContract("PreviewError");
  const handler = readFileSync(new URL("./handler.gyeol", import.meta.url), "utf8");
  const preview = compileService(handler)("preview");

  return createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (request, response) => {
    try {
      if (request.url !== previewPath) {
        request.resume();
        sendJson(response, 404, { code: "not_found" });
        return;
      }
      if (request.method !== "POST") {
        request.resume();
        response.setHeader("allow", "POST");
        sendJson(response, 405, { code: "method_not_allowed" });
        return;
      }
      if (request.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
        request.resume();
        sendJson(response, 415, { code: "unsupported_media_type" });
        return;
      }

      const length = request.headers["content-length"];
      const bytes = length !== undefined && Number(length) > maxBodyBytes ? undefined : await readBody(request);
      if (!bytes) {
        response.setHeader("connection", "close");
        sendJson(response, 413, { code: "body_too_large" });
        return;
      }

      let text: string;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        sendJson(response, 400, { code: "invalid_utf8" });
        return;
      }
      const decoded = decodeJson(text);
      if (!decoded.ok) {
        sendJson(response, 400, { code: decoded.error.code });
        return;
      }

      const issue = input.validate(decoded.value);
      if (issue) {
        sendJson(response, 422, { code: "invalid_contract", path: formatContractPath(issue.path) });
        return;
      }
      // The checked request contract guarantees these fields are strings.
      const { title, slug } = decoded.value as { title: string; slug: string };
      const result = preview(title, slug);
      if (typeof result !== "object") throw new Error("Preview handler must return a record.");
      const invalid = Object.hasOwn(result, "code");
      if ((invalid ? failure : output).validate(result)) {
        throw new Error("Preview handler returned a value outside its response contract.");
      }
      sendJson(response, invalid ? 422 : 200, result);
    } catch {
      if (request.aborted || response.destroyed) return;
      if (response.headersSent) response.destroy();
      else sendJson(response, 500, { code: "internal_error" });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createPreviewServer().listen(3000, "127.0.0.1", () => {
    console.log("Preview service listening on http://127.0.0.1:3000");
  });
}
