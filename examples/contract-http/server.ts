import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileContracts } from "../../src/contracts/compile-contracts.ts";
import { formatContractPath } from "../../src/contracts/validate-contract.ts";
import { compileService } from "../../src/service-language/compile-service.ts";
import { readJsonRequest, sendJson } from "./http-json.ts";

const previewPath = "/v1/preview";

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
      const decoded = await readJsonRequest(request, response);
      if (!decoded.ok) return;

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
