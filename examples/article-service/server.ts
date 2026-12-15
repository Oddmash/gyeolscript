import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatContractPath } from "../../src/contracts/validate-contract.ts";
import { compileService } from "../../src/service-language/compile-service.ts";
import { ServiceInputError } from "../../src/service-language/service-types.ts";
import { readJsonRequest, sendJson } from "../contract-http/http-json.ts";
import { openArticleStore, type Article } from "./article-store.ts";

const articlePath = "/v1/articles";

/** Binds checked GyeolScript functions to a local HTTP server and a versioned file store. */
export function createArticleServer(storePath: string) {
  const select = compileService(readFileSync(new URL("./handlers.gyeol", import.meta.url), "utf8"));
  const articleError = select("articleError");
  const create = select("createArticle");
  const read = select("readArticle");
  const list = select("listArticles");
  // The checked read handler ensures persisted and returned records have the article shape.
  const readArticle = (value: unknown) => read(value) as Article;
  const store = openArticleStore(storePath, readArticle);

  return createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (request, response) => {
    try {
      const url = request.url?.split("?", 1)[0];
      const collection = url === articlePath;
      const id = url?.match(/^\/v1\/articles\/([a-f0-9-]{36})$/)?.[1];
      if (!collection && !id) {
        request.resume();
        return sendJson(response, 404, { code: "not_found" });
      }

      if (request.method === "GET") {
        request.resume();
        if (collection) return sendJson(response, 200, list(store.list()));
        const article = id ? store.get(id) : undefined;
        return article
          ? sendJson(response, 200, readArticle(article))
          : sendJson(response, 404, { code: "not_found" });
      }
      if (!collection || request.method !== "POST") {
        request.resume();
        response.setHeader("allow", collection ? "GET, POST" : "GET");
        return sendJson(response, 405, { code: "method_not_allowed" });
      }

      const decoded = await readJsonRequest(request, response);
      if (!decoded.ok) return;
      let invalid: unknown;
      try {
        invalid = articleError(decoded.value);
      } catch (error) {
        if (!(error instanceof ServiceInputError)) throw error;
        return sendJson(response, 422, { code: "invalid_contract", path: formatContractPath(error.path.slice(1)) });
      }
      if (typeof invalid !== "string") throw new Error("Invalid article error response.");
      if (invalid) return sendJson(response, 422, { code: "invalid_article", path: invalid });

      const article = readArticle(create(decoded.value, randomUUID()));
      const inserted = store.insert(article);
      if (inserted === "conflict") return sendJson(response, 409, { code: "duplicate_article" });
      if (inserted === "full") return sendJson(response, 503, { code: "store_full" });
      response.setHeader("location", `${articlePath}/${article.id}`);
      return sendJson(response, 201, article);
    } catch {
      if (request.aborted || response.destroyed) return;
      if (response.headersSent) response.destroy();
      else sendJson(response, 500, { code: "internal_error" });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const storePath = process.argv[2];
  if (!storePath) throw new Error("Usage: node examples/article-service/server.ts <store.json>");
  createArticleServer(resolve(storePath)).listen(3001, "127.0.0.1", () => {
    console.log("Article service listening on http://127.0.0.1:3001");
  });
}
