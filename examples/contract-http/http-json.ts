import type { IncomingMessage, ServerResponse } from "node:http";
import { decodeJson } from "../../src/shared/decode-json.ts";

const maxBodyBytes = 8 * 1024;

export function sendJson(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

async function readBody(request: IncomingMessage): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  // Preserve the connection long enough to send the size error.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBodyBytes) return undefined;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

/** Reads bounded UTF-8 JSON or sends the corresponding HTTP input error. */
export async function readJsonRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<{ ok: false } | { ok: true; value: unknown }> {
  if (request.headers["content-type"]?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    request.resume();
    sendJson(response, 415, { code: "unsupported_media_type" });
    return { ok: false };
  }

  const length = request.headers["content-length"];
  const bytes = length !== undefined && Number(length) > maxBodyBytes ? undefined : await readBody(request);
  if (!bytes) {
    response.setHeader("connection", "close");
    sendJson(response, 413, { code: "body_too_large" });
    return { ok: false };
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    sendJson(response, 400, { code: "invalid_utf8" });
    return { ok: false };
  }
  const decoded = decodeJson(text);
  if (!decoded.ok) {
    sendJson(response, 400, { code: decoded.error.code });
    return { ok: false };
  }
  return decoded;
}
